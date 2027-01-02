## Techtaurant Frontend

### 환경 변수

아래 환경 변수가 필요합니다.

```bash
ORVAL_OPENAPI_URL = <OpenAPI_JSON_전체_URL>
NEXT_PUBLIC_API_BASE_URL = <실제_API_요청_주소>
NEXT_PUBLIC_ENV = local | development | production
```

`ORVAL_OPENAPI_URL`은 API 클라이언트 생성에만 사용하는 OpenAPI JSON 전체 주소입니다. `/v3/api-docs`까지 포함하며,
상용에서도 개발 서버의 스펙을 사용합니다. 실제 API 요청 주소는 `NEXT_PUBLIC_API_BASE_URL`로 별도 설정합니다.

`ORVAL_OPENAPI_URL`은 로컬 `.env`, GitHub Actions의 `development`·`production` 환경 변수, Cloudflare의 상용·Preview 빌드
환경 변수에 등록해주세요. CI는 GitHub 환경에 등록된 값을 읽습니다. Cloudflare 런타임 변수가 아닌 빌드 변수로 등록해야
합니다.

#### 테스트 서버에 없는 API를 쓰는 PR

새 API가 BE의 `integration/buzzet-refactoring`에만 있으면 `.github/backend-commit`에 그 브랜치에 합쳐진 BE 커밋의 SHA
40자를 적어 커밋합니다. CI는 `ORVAL_OPENAPI_URL` 대신 그 커밋의 BE를 직접 띄워 받은 명세로 API 클라이언트를 만듭니다.
Cloudflare 빌드에는 적용되지 않습니다.

- 더 새로운 API가 필요하면 SHA를 바꿉니다. 브랜치의 마지막 커밋은
  `git ls-remote https://github.com/techtaurant/be integration/buzzet-refactoring`으로 봅니다.
- 필요한 BE가 테스트 서버에 배포되면, `dev`에 합치기 전에 파일을 지웁니다.
- 같은 명세를 로컬에서 만들 때는 `.github/scripts/backend-openapi.sh generate <저장소 밖의 파일>`을 실행하고, 그 파일의
  경로를 `ORVAL_OPENAPI_URL`에 넣어 `pnpm api:generate`를 돌립니다. Docker, JDK 17, `jq`, `python3`이 필요합니다.

### Cloudflare 배포

`techtaurant` Worker 하나에서 `main`은 Production, `dev`와 작업 브랜치는 Preview로 배포합니다.

| 설정                                 | 상용                        | 테섭                          | 작업 브랜치 Preview                      |
| ------------------------------------ | --------------------------- | ----------------------------- | ---------------------------------------- |
| 브랜치                               | `main`                      | `dev`                         | `main`·`dev` 외 브랜치                   |
| 주소                                 | `techtaurant.com`           | `dev.preview.techtaurant.com` | `<preview-name>.preview.techtaurant.com` |
| Build command                        | `pnpm run cf:build:prod`    | `pnpm run cf:build:dev`       | `pnpm run cf:build:dev`                  |
| Deploy / Preview command             | `pnpm run cf:deploy`        | `pnpm run cf:deploy:preview`  | `pnpm run cf:deploy:preview`             |
| `NEXT_PUBLIC_API_BASE_URL` 빌드 변수 | 상용 API 주소               | 개발 API 주소                 | 개발 API 주소                            |
| `ORVAL_OPENAPI_URL` 빌드 변수        | 개발 OpenAPI JSON 전체 주소 | 개발 OpenAPI JSON 전체 주소   | 개발 OpenAPI JSON 전체 주소              |

Cloudflare Builds의 Production branch는 `main`으로 지정하고, 나머지 브랜치는 Preview 빌드를 활성화합니다. 커스텀
도메인은 `techtaurant.com`을 Production 전용, `preview.techtaurant.com`을 Preview 전용으로 연결합니다.

`NEXT_PUBLIC_ENV`는 빌드 스크립트가 상용은 `production`, 테섭과 Preview는 `development`로 지정합니다. 배포 명령은 미리
빌드한 `.open-next`를 사용합니다.

### 개발 환경 시작

로컬 HTTPS 개발 환경 기준

로컬 접속 주소:

- `https://local.techtaurant.com:3010`

사전 준비:

- `mkcert`가 설치되어 있어야 합니다.

실행 순서:

```bash
pnpm install # 패키지 설치
pnpm api:generate # API codegen
pnpm setup:https # mkcert로 local.techtaurant.com 인증서 등록
pnpm dev:https # https://local.techtaurant.com:3010 개발 서버 실행
```

### E2E

`e2e/`의 Playwright 테스트는 실제 화면을 브라우저로 열어 봅니다. BE가 필요한 테스트는 로컬에 BE를 띄워 돌립니다. CI는 BE
없이 도는 `@no-api` 테스트만 돌리므로, 화면을 바꾸는 PR은 로컬에서 돌린 명령과 결과를 본문에 적습니다.

개발 서버를 향해 돌리지 않습니다. 다른 사람의 데이터와 섞이고, 만든 데이터를 지울 방법이 없습니다.

#### 로컬에서 돌리기

Docker, `.nvmrc`의 Node.js, pnpm이 필요합니다. 3000, 5432, 8080번 포트가 비어 있어야 합니다.

1. [BE 저장소](https://github.com/techtaurant/be)의 `dev`를 받아, 그 폴더에서 `.env`를 만듭니다.

   ```bash
   cp -n .env.example .env # 이미 있는 .env는 덮어쓰지 않는다
   ```

   `.env`에서 네 값을 고칩니다. 나머지는 그대로 둡니다.

   | 이름                   | 값                                                       |
   | ---------------------- | -------------------------------------------------------- |
   | `DB_HOST`              | `db`                                                     |
   | `JWT_SECRET`           | 32자 이상의 아무 글자. `openssl rand -hex 32`로 만듭니다 |
   | `GOOGLE_CLIENT_ID`     | 비어 있지 않은 아무 글자                                 |
   | `GOOGLE_CLIENT_SECRET` | 비어 있지 않은 아무 글자                                 |

2. 같은 폴더에서 BE를 띄웁니다. 처음에는 이미지를 만드느라 몇 분 걸립니다.

   ```bash
   docker compose ps # 이미 떠 있으면 아래 줄은 건너뛴다. up은 떠 있는 컨테이너를 새로 만들 수 있다
   docker compose up -d db app
   curl -fsS --retry 60 --retry-delay 2 --retry-all-errors -o /dev/null http://localhost:8080/v3/api-docs # 다 뜰 때까지 기다린다
   ```

3. 이 저장소에서 띄운 BE의 명세로 API 클라이언트를 만들고 테스트를 돌립니다.

   ```bash
   pnpm install # 패키지 설치
   pnpm exec playwright install chromium # 테스트에 쓰는 브라우저. 처음 한 번만
   ORVAL_OPENAPI_URL=http://localhost:8080/v3/api-docs NEXT_PUBLIC_API_BASE_URL=http://localhost:8080 pnpm api:generate
   API_URL=http://localhost:8080 DEV_TEST_LOGIN_PASSWORD=<팀에서 받은 값> pnpm test:e2e
   ```

   한 파일만 돌리려면 `pnpm test:e2e e2e/post-read.spec.ts`처럼 뒤에 경로를 붙입니다. BE 없이 도는 테스트만 돌리려면
   `pnpm test:e2e --grep @no-api`를 실행합니다.

끝나면 BE 폴더에서 `docker compose down`으로 내립니다. 만든 데이터는 남고, 비우지 않아도 테스트를 다시 돌릴 수 있습니다.

- 테스트가 개발용 로그인의 400으로 실패하면 `DEV_TEST_LOGIN_PASSWORD`의 값이 맞는지 봅니다.
- 화면이 BE의 `dev`에 아직 없는 API를 쓰면 1번에서 그 API가 있는 BE 브랜치를 받습니다.
- BE의 코드를 새로 받았으면 `docker compose up -d --build app`으로 이미지를 다시 만듭니다.
- BE의 `.env`에서 `DB_PORT`와 `SERVER_PORT`는 바꾸지 않습니다. 컨테이너 안의 포트까지 함께 바뀌어 연결되지 않습니다.
- 전달 하네스(`techtaurant-total`)를 쓸 수 있으면 그 저장소의 루트에서
  `.claude/skills/techtaurant-harness-skill/scripts/sandbox.sh e2e techtaurant-fe`를 실행합니다. FE, BE, DB를 한 번에
  띄워 돌립니다.

#### 환경 변수

| 이름                      | 뜻                                                                | 없으면                                                |
| ------------------------- | ----------------------------------------------------------------- | ----------------------------------------------------- |
| `API_URL`                 | 테스트가 데이터를 만들 때 부르는 BE. `http://localhost:8080`      | BE가 필요한 테스트가 빠진 이름을 알려 주고 실패합니다 |
| `DEV_TEST_LOGIN_PASSWORD` | 개발용 로그인에 보내는 값. 팀에 물어 받습니다                     | 위와 같습니다                                         |
| `WEB_URL`                 | 이미 떠 있는 FE. 로컬 BE를 보도록 빌드한 FE만 씁니다              | FE를 빌드해 띄우고, 테스트가 끝나면 닫습니다          |
| `PORT`                    | 빌드한 FE를 띄울 포트. BE의 `CORS_ORIGINS`에도 그 주소를 더합니다 | 3000번에 띄웁니다                                     |

- `API_URL`에는 `http://localhost:<포트>`와 전달 하네스의 `http://<이름>.localhost:<포트>`만 쓸 수 있습니다. 다른 주소면
  테스트가 요청을 보내지 않고 실패합니다. `127.0.0.1`도 쓰지 않습니다. 로그인 쿠키가 `localhost`에 띄운 FE로 전해지지
  않습니다.
- 로그인 값은 저장소와 PR에 적지 않습니다. 실패 기록(`test-results`의 trace)에도 그 값이 들어 있으므로 PR에 올리지
  않습니다.

#### 테스트 쓰기

| 함수                                                | 하는 일                                                               |
| --------------------------------------------------- | --------------------------------------------------------------------- |
| `createUniqueName(label)`                           | 이름과 제목 뒤에 고유한 글자를 붙입니다                               |
| `loginAsMember(context, name)`                      | 그 이름의 회원으로 로그인합니다. 없는 회원이면 만듭니다               |
| `getMyUserId(context)`                              | 로그인한 회원의 id를 돌려줍니다                                       |
| `publishPost(context, { title, content, tags, … })` | 글을 발행하고 id를 돌려줍니다. `createdAt`을 주면 그때 쓴 글이 됩니다 |
| `deletePost(context, postId)`                       | 내가 쓴 글을 지웁니다                                                 |
| `createOrganization(context, { name, … })`          | 조직을 만들고 id를 돌려줍니다. 만든 회원이 관리자가 됩니다            |
| `createSeries(context, { title, postIds, … })`      | 시리즈를 만들고 글을 순서대로 담은 뒤 id를 돌려줍니다                 |
| `getPostLines(context, postId)`                     | 글 원문의 줄마다 서버가 붙인 id와 줄 번호를 돌려줍니다                |
| `createRoom(context, roomName)`                     | 그 이름을 태그로 단 글을 발행하고 방 id를 돌려줍니다                  |
| `createMessage(context, { roomIds, content })`      | 고른 방에 메시지를 올리고 메시지 id를 돌려줍니다                      |
| `followUser(context, userId)`                       | 그 사람을 팔로우합니다. 그 사람에게 안 읽은 알림이 생깁니다           |
| `followOrganization(context, organizationId)`       | 그 조직을 팔로우합니다                                                |
| `waitForAppReady(page)`                             | 로그인 확인이 끝나 로그인 버튼이나 내 메뉴가 보일 때까지 기다립니다   |

- 함수는 `e2e/common`에 있습니다. 새 준비 함수는 그 API를 처음 쓰는 화면의 PR이 `e2e/common/<대상>.ts`에 만들고,
  `api.ts`의 `requestApi`로 BE를 부릅니다. 이미 있으면 그것을 씁니다.
- 테스트는 자기가 만든 데이터만 봅니다. 이름과 제목에 `createUniqueName`을 쓰고, 목록 전체의 개수 대신 그 글자가 든 줄만
  셉니다.
- 글에는 태그를 하나 이상 넣습니다. 태그가 곧 방이 됩니다. 태그 이름에도 `createUniqueName`을 씁니다. 처음 쓰는 태그를
  두 테스트가 동시에 만들면 한쪽의 발행이 실패합니다.
- `e2e/` 안의 파일은 `@playwright/test`와 `e2e/` 안의 파일만 가져옵니다. 이 폴더만 떼어 돌리는 환경이 있습니다.
- BE 없이 도는 테스트에만 `@no-api` 태그를 붙입니다.

#### 목업 테스트 옮기기

1. spec을 같은 파일 이름과 테스트 제목으로 `e2e/`에 옮깁니다. `test.use`와 도우미 함수도 함께 옮깁니다.
2. 주소를 [화면 주소](#화면-주소) 표대로 바꾸고, 시드 id는 준비 함수가 돌려준 id로 바꿉니다.
3. `loginAsMember`와 준비 함수로 데이터를 만듭니다.
4. `techtaurantMockStore`를 기다리던 줄은 `waitForAppReady`로, 저장소를 읽던 확인은 새로고침한 화면의 확인으로 바꿉니다.
5. 로컬에 BE를 띄워 돌리고 명령, 결과, 옮기지 못한 테스트와 까닭을 PR 본문에 적습니다.

아래 테스트는 옮기지 않습니다.

| 옮기지 않는 테스트                           | 까닭                                          | 대신                                                       |
| -------------------------------------------- | --------------------------------------------- | ---------------------------------------------------------- |
| `mock-store.spec.ts`, `publish-post.spec.ts` | 목업의 저장소를 확인합니다                    | 없음                                                       |
| 앱 스크립트가 돌기 전의 스켈레톤             | 서버가 첫 데이터를 HTML에 넣습니다            | 컴포넌트 테스트                                            |
| 옛 `?msg=` 주소                              | 상용에 나간 적이 없습니다                     | 없음                                                       |
| 이미지 올리기                                | 이미지 저장소가 없는 로컬에서는 되지 않습니다 | 컴포넌트 테스트. 전달 하네스를 쓸 수 있으면 E2E도 옮깁니다 |
| "어제", "7일 전" 같은 글자                   | 메시지는 과거 시각으로 만들 수 없습니다       | `format-date.ts`의 단위 테스트                             |
| DB 전체에 기대는 순위                        | 여러 테스트가 DB 하나를 함께 씁니다           | 순서는 BE 통합 테스트, 화면은 컴포넌트 테스트              |

### PR 화면 캡처

화면을 바꾸는 PR에는 1440px과 390px 캡처를 붙입니다. 색이 바뀌면 다크와 라이트를 모두 붙입니다. 아래 명령은 경로마다 두
폭과 두 테마로 네 장을 찍습니다.

```bash
pnpm install # 패키지 설치
pnpm api:generate # API codegen
pnpm exec playwright install chromium # 캡처에 쓰는 브라우저. 처음 한 번만
pnpm shots /search # 빌드해서 띄우고 네 장을 찍은 뒤 서버를 닫는다
```

그림은 `screenshots/<경로 이름>-<너비>-<테마>.png`에 남고 커밋되지 않습니다. 예를 들어 `/search`는
`search-1440-dark.png`, `/`는 `home-1440-dark.png`입니다. PR 본문의 「스크린샷 / 영상」 칸에 끌어다 놓습니다.

| 명령                                              | 하는 일                                  |
| ------------------------------------------------- | ---------------------------------------- |
| `pnpm shots /search /posts`                       | 여러 경로를 한 번에 찍습니다             |
| `PORT=3100 pnpm shots /posts`                     | 3000번을 다른 서버가 쓰고 있을 때 씁니다 |
| `WEB_URL=http://localhost:3000 pnpm shots /posts` | 빌드하지 않고 이미 떠 있는 FE를 찍습니다 |

붙이기 전에 그림을 열어 봅니다.

- 덜 그려진 채 찍혀도 명령은 성공합니다. 빠진 부분이 있으면 다시 찍습니다.
- 데이터는 `http://localhost:8080`의 BE에서 읽습니다. BE를 띄우지 않으면 오류 없이 빈 목록이 찍힙니다. `WEB_URL`을 주면
  그 FE가 쓰는 BE에서 읽습니다.
- 390px 그림은 페이지 전체를 찍으므로 하단 메뉴가 중간에 보입니다.
- 공개 저장소입니다. 개발 서버의 데이터로 찍었으면 다른 사람의 이메일 같은 개인 정보가 없는지 봅니다.

### 게시글 본문 렌더링

게시글 상세와 글쓰기 미리보기는 `src/shared/ui/post-content/post-content.tsx`의 `PostContent`를 사용합니다.
`src/shared/lib/markdown/render-post-markdown.ts`가 Markdown과 첨부 이미지를 처리하고 HTML을 정제합니다.

댓글과 답글도 `src/features/post-comments/ui/post-detail-comment-item.tsx`에서 `renderPostMarkdown`(`comment` 모드)과
`PostContent`를 사용하므로 아래 문법을 동일하게 지원합니다. 다만 원문 HTML은 표시하지 않고 입력한 글자 그대로 보여
줍니다. 작성·수정 창에는 Markdown 원문을 입력하며, 삭제·차단된 댓글은 안내 문구만 표시합니다.

- Mermaid: `mermaid` 코드 블록을 다이어그램으로 표시합니다. 문법 오류가 있으면 코드 원문을 유지합니다.
- Diff: `diff` 코드 블록의 `+` 추가 행과 `-` 삭제 행을 강조합니다.
- 수식: `$...$`, `$$...$$`, `\(...\)`, `\[...\]`를 지원합니다. 인라인 코드와 일반 코드 블록 안에서는 변환하지 않습니다.

Mermaid와 KaTeX는 필요한 본문에서 비동기로 로드하며, 다이어그램은 화면 테마에 맞춰 다시 그립니다. 수식은 파싱 단계에서
원문을 보존하고, HTML 정제 이후 KaTeX로 표시합니다. 잘못된 수식은 원문과 오류 표시를 남깁니다.

### 아키텍쳐

코드베이스의 **응집도는 높이고** **결합도는 낮춰** 디버깅에 용이한 구조를 만들고, **확장성**을 챙기기 위해
[FSD](https://feature-sliced.design/docs/get-started/overview) (Feature Sliced Design)을 재해석해 사용합니다.

> 1. pages router와의 충돌을 방지하기 위해 pages layer는 views로 네이밍을 변경해서 사용합니다.
> 2. app layer는 FSD 규칙과 달리, Next.js 라우터로 사용합니다.

Layer > Slice > Segment 순으로 구성되며, 더 깊은 디렉토리는 권장하지 않습니다.

1. 상위 Layer의 코드를 하위 Layer에서 import할 수 없습니다.
   - `entities/posts/ui`에서 `features/posts/lib`를 import할 수 없습니다.
   - 이런 경우, 두 레이어의 코드가 적절한 위치에 배치되었는지 고민해야 합니다.

2. 같은 Layer의 Slice 간에는 import 할 수 없습니다.
   - `entities/posts/api`에서 `entities/users/api`를 import 할 수 없습니다.
   - 매우 특수한 경우가 아니라면, 상위 Layer에서 조합하거나 하위 Layer로 이동시켜 해결할 수 있습니다.

각 Layer별로 위치해야 할 코드:

- **app**: 레이아웃, 컴포넌트 등을 조합해 라우팅 엔트리를 담당
  - import 가능: 모든 하위 layer
  - SSR을 위해 데이터 fetch 역할 수행 가능
- **views**: 하나의 URL에 대한 모든 기능을 묶은 컨테이너 레벨 관리
  - import 가능: widgets, features, entities, shared layer
  - ex: 게시물 리스트 페이지...
- **widgets**: 하나의 독립적이고, 완전한 기능을 갖춘 덩어리
  - import 가능: features, entities, shared layer
  - ex: 헤더, 푸터...
- **features**: 비즈니스 로직, 사용자 액션과 관련된 재사용 가능한 훅, 컴포넌트, 유틸 관리
  - import 가능: entities, shared layer
  - ex: 게시글 임시 저장 hook, 비즈니스 로직이 포함된 게시글 컴포넌트...
- **entities**: DTO 타입, API 요청, 순수 컴포넌트, 파싱 로직 등 관리
  - import 가능: shared layer
  - ex: 게시글 조회 함수, 게시글 DTO, 게시글 컴포넌트, slug 파싱 유틸...
- **shared**: 도메인/비즈니스 로직과 관련 없는 공용 유틸, 훅, 컴포넌트, 상수 등 관리
  - shared layer에는 slice 없이 segment부터 시작합니다.
  - ex: useInterval 훅, 공통 버튼 컴포넌트...

Segment는 각 Slice별로 필요한 것만 사용합니다.

- **ui**: 컴포넌트, 스타일 등
- **api**: API 요청 함수, 캐시 키 등
- **model**: DTO 타입, 데이터 구조 변환 함수, 커스텀 훅 등
- **lib**: 유틸 함수 등
- **config**: 설정 파일, 상수, 객체 등

### 화면 만들기 규칙

새 화면을 만들 때 여러 화면이 함께 지키는 규칙입니다. 표에는 아직 만들지 않은 화면의 주소도 미리 정해 두었습니다. 작업
순서와 배경은 [상위 이슈 #163](https://github.com/techtaurant/techtaurant-fe/issues/163)에 있습니다.

#### 화면 주소

| 화면           | 주소                                                                                                                          | 지금 주소의 처리                                                                                                                                     |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| 홈             | `/`. 거르는 값은 `?feed=following`, `?type=message`(여러 번), `?sort=LIKE`, `?period=WEEK`. 입력창은 `?compose=`, `?mention=` | 홈이 나오기 전까지 `/posts`로 보냅니다(307)                                                                                                          |
| 글 목록        | `/posts`도 홈과 같은 화면입니다(200)                                                                                          | `authorId`, `tagIds`, `sort`, `period`가 붙은 옛 주소는 새 주소로 잇습니다([BZ-F051 #250](https://github.com/techtaurant/techtaurant-fe/issues/250)) |
| 글             | `/posts/[postId]?line=`                                                                                                       | `?target=comment`도 계속 엽니다                                                                                                                      |
| 프로필         | `/users/[userId]?tab=&category=<경로>`                                                                                        | 옛 `?categoryId=`도 엽니다([BZ-F109 #308](https://github.com/techtaurant/techtaurant-fe/issues/308)). 목업의 `/profile/…`은 만들지 않습니다          |
| 임시 저장      | `/users/<내 id>?tab=drafts`                                                                                                   | `/write/drafts`를 새 주소로 잇습니다([BZ-F111 #310](https://github.com/techtaurant/techtaurant-fe/issues/310))                                       |
| 글쓰기         | `/write`. 이어 쓰기는 `?draftId=`, 고치기는 `?postId=`                                                                        | 그대로입니다. 목업의 `?draft=`, `?edit=`는 쓰지 않습니다                                                                                             |
| 검색           | `/search?query=&tab=`                                                                                                         | 그대로 두고 `tab`만 더합니다. 목업의 `?q=`는 쓰지 않습니다                                                                                           |
| 방             | `/rooms`, `/rooms/[roomId]?filter=&focus=`                                                                                    | 새 주소입니다. 목업의 `?msg=`는 만들지 않습니다                                                                                                      |
| 링크           | `/links/[linkId]`                                                                                                             | 새 주소입니다                                                                                                                                        |
| 조직           | `/orgs/[orgId]?tab=&category=<경로>`, `/orgs/new`, `/orgs/[orgId]/edit`                                                       | 새 주소입니다                                                                                                                                        |
| 활동, 에이전트 | `/activity?tab=`, `/agents`                                                                                                   | 새 주소입니다                                                                                                                                        |

- 화면 주소는 `src/shared/config/navigation.ts`의 함수로만 만듭니다. 새 화면을 만드는 PR이 그 화면의 함수를 같은 파일에
  더합니다. 이름은 목업의 `navigation.ts`를, 값은 위 표를 따릅니다.
- 페이지 파일은 `src/app/(main)/<주소>/page.tsx`에 둡니다.
- 옛 주소를 새 주소로 보낼 때는 `redirect`(307)를 씁니다. `permanentRedirect`(308)는 브라우저가 기억해서 되돌릴 수
  없으므로 쓰지 않습니다.
- `/posts`를 `/`로 보내지 않습니다. 옛 308을 기억한 브라우저가 두 주소를 끝없이 오갑니다.
- 주소의 id가 UUID가 아니면 API를 부르지 않고 `notFound()`로 보냅니다.
- 모르는 값은 기본값으로 읽습니다. 기본값은 주소에 적지 않습니다.

#### 검색 노출

| 화면                                                                                 | 검색에 넣나요                       | 대표 주소(canonical) |
| ------------------------------------------------------------------------------------ | ----------------------------------- | -------------------- |
| `/`, `/posts`                                                                        | 넣습니다                            | `/`                  |
| `/posts/[postId]`                                                                    | 공개 글만 넣습니다                  | 값 없는 자기 주소    |
| `/users/[userId]`, `/orgs/[orgId]`                                                   | 넣습니다. 글 탭이 아니면 뺍니다     | 값 없는 자기 주소    |
| `/rooms`, `/rooms/[roomId]`                                                          | 넣습니다                            | 값 없는 자기 주소    |
| `/links/[linkId]`                                                                    | 대화가 하나라도 있으면 넣습니다     | 값 없는 자기 주소    |
| `/search`                                                                            | 뺍니다. 링크는 따라가게 둡니다      | 없음                 |
| `/activity`, `/agents`, `/write`, `/write/drafts`, `/orgs/new`, `/orgs/[orgId]/edit` | 뺍니다. 링크도 따라가지 않게 합니다 | 없음                 |

- 공개 화면은 `robots`를 적지 않습니다. 상용만 검색에 넣는 일은 `src/app/layout.tsx`가 합니다. 뺄 때만 적습니다.
- 내용을 거르는 값(`feed`, `type`, `sort`, `period`, `filter`, `tab`, `category`)이 붙으면
  `index: false, follow: true`로 둡니다.
- 보는 자리나 입력창만 바꾸는 값(`focus`, `line`, `target`, `compose`, `mention`)은 빼지 않고, 대표 주소를 값 없는
  주소로 둡니다.
- 없는 대상, 비공개, 읽기 실패는 제목에 종류 이름만 쓰고 `index: false, follow: false`로 둡니다.
- 사이트맵에는 지금처럼 홈과 글만 넣습니다. `src/app/robots.ts`는 바꾸지 않습니다.

#### 첫 화면 데이터

- 본문 열에 처음 보이는 첫 쪽만 서버에서 읽습니다. 옆 열, 다음 쪽, 로그인한 사람만 보는 것은 브라우저에서 읽습니다. 지금
  `src/app/(main)/posts/page.tsx`가 하는 방법과 같습니다.
- 서버에서 읽을 때는 `cache: 'no-store'`와 `cookieHeader`를 넘깁니다. 쿠키가 없으면 내가 차단한 사람의 글이 섞입니다.
- 상세는 `prefetchDetailQuery`로 읽습니다. 404만 없는 화면으로 보내고, 로그인 만료(401)와 다른 실패는 브라우저가 다시
  읽습니다.
- `generateMetadata`는 쿠키 없이 읽습니다. 제목에는 공개된 내용만 씁니다.
- 페이지 파일마다 `export const dynamic = 'force-dynamic'`을 직접 적습니다.
- `loading.tsx`는 방 상세에만 둡니다. 다른 공개 화면에 두면 없는 대상도 200으로 응답할 수 있습니다.

#### 쿼리 키와 목록

- 쿼리 키는 `src/entities/<대상>/api`의 `get<대상>QueryKey` 함수로만 만듭니다. 함수는 orval이 만든 키를 감쌉니다.
- 메시지가 들어 있는 조회만 앞부분을 손으로 짓습니다: `['messages', …]`. 추천을 누르면 같은 메시지가 보이는 모든 목록을
  한 번에 고치기 위해서입니다. 검색의 전체 탭과 메시지 탭도 `['messages', 'search', …]`로 시작합니다.
- 목록 훅은 `src/entities/post-list/api/use-get-post-list.ts`의 모양을 따릅니다. 조건을 바꾸는 동안에는 앞 결과를 흐리게
  둡니다.
- 이어 보기(cursor) 목록은 `orval.config.ts`의 `operations`에 메서드 이름을 더합니다(`useInfinite: true`,
  `useInfiniteQueryParam: 'cursor'`).
- 목록의 끝은 `src/shared/ui/intersection-observer`의 `Observer`로 알아챕니다. 다음 쪽이 없거나 읽는 중이면 부르지
  않습니다.

#### 내 상태와 갱신

- 글과 메시지의 내 추천·리포스트 상태는 응답에 함께 온 `likeStatus`, `isReposted`를 씁니다. 따로 읽지 않습니다.
- 방의 참여와 알림 끔만 `GET /api/rooms/me/states`로 따로
  읽습니다([BZ-B021 be#363](https://github.com/techtaurant/be/issues/363)). 로그인했을 때만 부르고 한 번에 방 100개까지
  보냅니다. 답이 오기 전에는 글자가 바뀌는 버튼 자리에 스켈레톤을 둡니다.
- 방의 안 읽은 수는 참여한 방 목록(`GET /api/users/me/rooms`, 훅은 `useGetMyRooms`)에만
  있습니다([BZ-B028 be#370](https://github.com/techtaurant/be/issues/370),
  [BZ-F135 #334](https://github.com/techtaurant/techtaurant-fe/issues/334)). 사이드바의 숫자, "방" 메뉴의 점, 방 목록의
  배지가 모두 이 조회 하나를 봅니다.
- 행동이 성공하면 관련 조회를 무효화합니다. 응답을 기다리지 않고 화면을 먼저 고치는 것은 메시지의 추천·리포스트와 방의
  참여·알림 끄기뿐입니다.
- 메시지를 먼저 고칠 때는 `patchCachedMessage`로 `['messages']` 아래의 같은 메시지를 모두 고칩니다. 성공하면 한 번 더
  고치고, 실패하면 되돌리고 토스트를 보입니다. 목록을 다시 읽지 않고, `cancelQueries`도 부르지 않습니다. 다음 쪽을 읽던
  요청까지 취소되기 때문입니다.

#### 상태 화면

- **읽는 중**: 데이터가 없으면 그 화면 모양의 스켈레톤을 보입니다. `role="status"`와 "피드를 불러오는 중" 같은 이름을
  붙입니다.
- **실패**: 데이터가 없으면 `LoadErrorState`를 보입니다. 문구는 "피드를 불러오지 못했어요.", 버튼은 "다시 시도"입니다.
  이미 보이는 데이터는 다시 읽기가 실패해도 지우지 않습니다.
- **비었음**: 결과가 0개일 때만 보입니다. 실패를 빈 상태로 보이지 않습니다.
- **행동 실패**: 토스트로 "추천하지 못했어요. 잠시 후 다시 시도해 주세요."처럼 알립니다. 까닭에 따라 문구가 다르면
  `ApiError`의 `customStatusCode`로 고릅니다. 까닭이 너무 많아 FE가 다 적을 수 없는 곳만 서버가 준 `message`를 보입니다.
- **권한 없음**: 볼 수 없는 탭과 버튼은 숨깁니다. 화면 전체를 볼 수 없으면 까닭과 돌아갈 버튼 하나를 보입니다.
- **로그인 필요**: 행동 앞에서 `useEnsureLoggedIn`으로 확인합니다. 로그인해야 보는 화면은 `LoginRequired`로
  감쌉니다([BZ-F018 #217](https://github.com/techtaurant/techtaurant-fe/issues/217)). 화면을 열자마자 로그인으로 보내지
  않습니다.

#### 글자와 시각

- 화면 글자는 번역하지 않습니다. 파일 위쪽에 한국어 상수로 적습니다.
- 시각 글자는 `src/shared/lib/format-date.ts`의 함수로만 만듭니다. 서버와 브라우저 모두 한국 시간으로 계산합니다.
- "3분 전"처럼 지금 시각에 따라 바뀌는 글자는 `<time dateTime={…} suppressHydrationWarning>` 안에 둡니다.

#### 파일 위치

- 한 화면에서만 쓰는 부품은 `src/views/<화면>/ui`에 둡니다. 두 화면 이상이 쓰면 아래층으로 내립니다. 위층과 같은 층의
  다른 폴더는 가져올 수 없습니다.
- 메시지는 `src/features/message-interactions`가 내보내는 카드로 그립니다. 화면마다 버튼을 다시 끼우지 않습니다. 답글
  묶음은 `src/entities/message`에 있습니다([BZ-F043 #242](https://github.com/techtaurant/techtaurant-fe/issues/242)).
- 목업의 `lib/store`, `data`, `hooks/use-all-*`는 옮기지 않습니다. 서버 데이터로 바뀝니다.
