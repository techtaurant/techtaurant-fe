// pnpm shots <경로...>의 진입점이다. Playwright는 명령줄 인자를 테스트 파일 필터로 읽으므로,
// 경로는 환경 변수로 넘기고 스크린샷 전용 설정으로 Playwright를 실행한다.
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const projectRoot = fileURLToPath(new URL('../..', import.meta.url));
const playwrightCliPath = createRequire(import.meta.url).resolve('@playwright/test/cli');
const routePaths = process.argv.slice(2);

const playwrightRun = spawnSync(
  process.execPath,
  [playwrightCliPath, 'test', '--config', 'playwright.shots.config.ts'],
  {
    cwd: projectRoot,
    stdio: 'inherit',
    env: { ...process.env, SHOTS_ROUTE_PATHS: JSON.stringify(routePaths) },
  },
);

process.exit(playwrightRun.status ?? 1);
