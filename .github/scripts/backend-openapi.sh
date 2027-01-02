#!/usr/bin/env bash
set -euo pipefail

BACKEND_URL=https://github.com/techtaurant/be.git
BACKEND_BRANCH=integration/buzzet-refactoring
COMMIT_FILE=$(dirname "${BASH_SOURCE[0]}")/../backend-commit
API_STARTUP_SECONDS=180

usage() {
  cat >&2 <<'USAGE'
사용법: backend-openapi.sh <명령>
  commit           .github/backend-commit의 BE 커밋이 통합 브랜치에 있는지 확인하고 출력한다
  generate <파일>  그 커밋의 BE를 띄워 OpenAPI 명세를 파일에 저장한다. git, docker, JDK 17, jq, python3이 필요하다
USAGE
  exit 2
}

fail() {
  printf '::error::%s\n' "$1" >&2
  exit 1
}

# 정리에 실패해도 원래의 종료 코드로 끝나야 한다.
clean_up() {
  set +e
  if [ "${#background_processes[@]}" -gt 0 ]; then
    kill "${background_processes[@]}"
    wait "${background_processes[@]}"
  fi
  docker rm --force --volumes "$database"
  docker image rm "$database"
  rm -rf "$workspace"
} >/dev/null 2>&1

read_commit() {
  commit=$(cat "$COMMIT_FILE") || fail ".github/backend-commit을 읽지 못했습니다"
  [[ $commit =~ ^[0-9a-f]{40}$ ]] || fail ".github/backend-commit에는 BE 커밋 SHA 40자(소문자)만 적어야 합니다"
}

# GitHub는 포크나 열린 PR의 커밋도 SHA만 알면 내려준다. 그래서 받아지는지가 아니라 통합 브랜치의 이력에 있는지를 본다.
clone_backend() {
  git clone --quiet --filter=tree:0 --no-checkout --single-branch --branch "$BACKEND_BRANCH" "$BACKEND_URL" "$backend" ||
    fail "BE 저장소의 $BACKEND_BRANCH 브랜치를 받지 못했습니다"
  git -C "$backend" rev-list HEAD >"$workspace/merged-commits"
  grep --quiet --line-regexp "$commit" "$workspace/merged-commits" ||
    fail "BE의 $BACKEND_BRANCH 브랜치에 없는 커밋입니다: $commit"
}

build_backend() {
  local database_build jar_build
  docker build --tag "$database" "$backend/docker/postgres" >"$workspace/database-build.log" 2>&1 &
  database_build=$!
  "$backend/gradlew" --project-dir "$backend" bootJar --no-daemon --console=plain &
  jar_build=$!
  background_processes=("$database_build" "$jar_build")
  wait "$jar_build" || fail "BE를 빌드하지 못했습니다: $commit"
  if ! wait "$database_build"; then
    cat "$workspace/database-build.log" >&2
    fail "BE의 DB 이미지를 빌드하지 못했습니다: $commit"
  fi
  background_processes=()
}

start_database() {
  docker run --detach --rm --name "$database" --publish 127.0.0.1::5432 \
    --env POSTGRES_DB=techtaurant --env POSTGRES_USER=techtaurant --env POSTGRES_PASSWORD=techtaurant \
    "$database" postgres -c shared_preload_libraries=pg_bigm >/dev/null || fail "BE의 DB를 띄우지 못했습니다"
  # 이미지가 초기화하는 동안 잠깐 뜨는 서버는 소켓으로만 받으므로 TCP로 확인한다.
  docker exec "$database" timeout 60 sh -c 'until pg_isready --quiet --host 127.0.0.1; do sleep 1; done' ||
    fail "BE의 DB가 준비되지 않았습니다"
}

# 실행하는 사람의 AWS 키나 Spring 설정이 섞이지 않도록 빈 환경에서 띄운다.
start_api() {
  local database_address api second
  database_address=$(docker port "$database" 5432/tcp)
  api_port=$(python3 -c 'import socket; s = socket.socket(); s.bind(("127.0.0.1", 0)); print(s.getsockname()[1])')
  env -i \
    LANG=C.UTF-8 \
    APP_NAME=techtaurant-be \
    APP_ENVIRONMENT=local \
    SERVER_PORT="$api_port" \
    CORS_ORIGINS=http://localhost \
    JWT_SECRET=openapi-only-secret-openapi-only-secret-openapi-only-secret-1234 \
    DB_HOST=127.0.0.1 \
    DB_PORT="${database_address##*:}" \
    DB_NAME=techtaurant \
    DB_USERNAME=techtaurant \
    DB_PASSWORD=techtaurant \
    GOOGLE_CLIENT_ID=openapi \
    GOOGLE_CLIENT_SECRET=openapi \
    AWS_ACCESS_KEY_ID=openapi \
    AWS_SECRET_ACCESS_KEY=openapi \
    "$(command -v "${JAVA_HOME:+$JAVA_HOME/bin/}java")" -jar "$backend"/build/libs/*.jar >"$workspace/api.log" 2>&1 &
  api=$!
  background_processes=("$api")

  for ((second = 0; second < API_STARTUP_SECONDS; second++)); do
    kill -0 "$api" 2>/dev/null || break
    if curl --fail --silent --max-time 5 "http://127.0.0.1:$api_port/actuator/health/readiness" >/dev/null; then
      return
    fi
    sleep 1
  done
  tail -n 100 "$workspace/api.log" >&2
  fail "BE를 띄우지 못했습니다: $commit"
}

save_openapi() {
  curl --fail --silent --show-error --max-time 60 "http://127.0.0.1:$api_port/v3/api-docs" >"$workspace/openapi.json" ||
    fail "BE에서 OpenAPI 명세를 받지 못했습니다: $commit"
  jq --exit-status '.openapi and (.paths | length > 0)' "$workspace/openapi.json" >/dev/null ||
    fail "BE가 준 OpenAPI 명세에 API가 없습니다: $commit"
  mv "$workspace/openapi.json" "$1"
}

case "$#:${1:-}" in
  1:commit | 2:generate) ;;
  *) usage ;;
esac

read_commit
workspace=$(mktemp -d "${RUNNER_TEMP:-/tmp}/backend-openapi.XXXXXX")
backend=$workspace/be
database=backend-openapi-$$
background_processes=()
trap clean_up EXIT
clone_backend

if [ "$1" = commit ]; then
  printf '%s\n' "$commit"
  exit
fi

git -C "$backend" checkout --quiet --detach "$commit" || fail "BE 커밋을 받지 못했습니다: $commit"
build_backend
start_database
start_api
save_openapi "$2"
