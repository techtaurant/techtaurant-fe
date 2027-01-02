import { defineConfig, devices } from '@playwright/test';

// 여러 작업이 서버를 동시에 띄울 수 있도록 포트는 PORT 환경 변수로 받는다.
const port = Number(process.env.PORT ?? 3000);
const localUrl = `http://localhost:${port}`;
const webUrl = process.env.WEB_URL;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: webUrl || localUrl,
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], locale: 'ko-KR' },
    },
  ],
  webServer: webUrl
    ? undefined
    : {
        command: `next build && next start --port ${port}`,
        url: `${localUrl}/search`,
        reuseExistingServer: false,
        timeout: 180_000,
        // 빌드할 때 굳는 값이다. 여기에 적어 두지 않으면 .env의 개발 서버 주소로 테스트가 돈다.
        env: {
          NEXT_PUBLIC_ENV: 'local',
          NEXT_PUBLIC_API_BASE_URL: 'http://localhost:8080',
        },
      },
});
