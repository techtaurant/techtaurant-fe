// e2e/ 없이 빌드하는 환경에서 next build의 타입 검사가 아래 import를 찾지 못해 멈추므로, tsconfig.json의 exclude에 넣었다.
import { defineConfig } from '@playwright/test';

import { createShotPlanFromEnvironment } from './e2e/shots/shot-plan';
import e2eConfig from './playwright.config';

// 경로가 잘못됐으면 서버를 빌드하기 전에 멈춘다. 테스트 파일은 서버 빌드와 함께 읽혀 그 전에 막지 못한다.
createShotPlanFromEnvironment();

export default defineConfig({
  ...e2eConfig,
  testDir: './e2e/shots',
  testMatch: '*.shots.ts',
  retries: 0,
  // 한꺼번에 많이 찍으면 화면이 느려져, 앱이 API를 부르기도 전에 요청이 잠잠하다고 보고 덜 그려진 채 찍는다.
  workers: 2,
  reporter: 'list',
});
