import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';

import { expect, test } from '@playwright/test';

import { captureShot } from './shots/capture-shot';
import type { Shot } from './shots/shot-plan';

const DESKTOP = { width: 1440, height: 900 } as const;
const MOBILE = { width: 390, height: 844 } as const;

const DESKTOP_DARK_SHOT: Shot = {
  routePath: '/search',
  viewport: DESKTOP,
  theme: 'dark',
  fileName: 'search-1440-dark.png',
};

const SEARCH_SHOTS: Shot[] = [
  DESKTOP_DARK_SHOT,
  { routePath: '/search', viewport: DESKTOP, theme: 'light', fileName: 'search-1440-light.png' },
  { routePath: '/search', viewport: MOBILE, theme: 'dark', fileName: 'search-390-dark.png' },
  { routePath: '/search', viewport: MOBILE, theme: 'light', fileName: 'search-390-light.png' },
];

// PNG는 16번째 바이트부터 4바이트에 그림의 너비를 적는다.
function readPngWidth(png: Buffer) {
  return png.readUInt32BE(16);
}

test.describe('pnpm shots /search', { tag: '@no-api' }, () => {
  for (const shot of SEARCH_SHOTS) {
    test(`${shot.fileName}을 ${shot.viewport.width}px ${shot.theme} 테마로 찍는다`, async ({ page }, testInfo) => {
      const filePath = testInfo.outputPath(shot.fileName);

      await captureShot(page, shot, filePath);

      expect(existsSync(filePath), `${shot.fileName} 파일이 있다`).toBe(true);
      expect(readPngWidth(await readFile(filePath))).toBe(shot.viewport.width);
      await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${shot.theme}\\b`));
    });
  }
});

test('API 응답을 기다린 뒤에 찍는다', { tag: '@no-api' }, async ({ page }, testInfo) => {
  const events: string[] = [];
  // 느린 컴퓨터에서도 요청이 나간 뒤에 화면이 다 열리도록, 그림 하나를 붙잡아 load를 미룬다.
  await page.addInitScript(() => {
    new Image().src = '/hold-load.png';
  });
  await page.route('**/hold-load.png', async (route) => {
    await page.waitForRequest('**/api/users/me');
    await route.abort();
  });
  await page.route('**/api/users/me', async (route) => {
    await page.waitForLoadState('load');
    await delay(2_000);
    events.push('API 응답');
    await route.fulfill({ status: 401, json: { status: 3001, message: '로그인이 필요합니다' } });
  });
  // 파일이 생긴 때는 찍기를 마친 때라서, 찍기 시작한 때를 적는다.
  const takeScreenshot = page.screenshot.bind(page);
  page.screenshot = (options) => {
    events.push('캡처');
    return takeScreenshot(options);
  };

  await captureShot(page, DESKTOP_DARK_SHOT, testInfo.outputPath(DESKTOP_DARK_SHOT.fileName));

  expect(events).toEqual(['API 응답', '캡처']);
});
