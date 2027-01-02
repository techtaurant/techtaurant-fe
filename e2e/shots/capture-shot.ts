import type { Page } from '@playwright/test';
import { expect } from '@playwright/test';

import type { Shot } from './shot-plan';
import { THEME_STORAGE_KEY } from './shot-plan';

// 저장된 테마로 경로를 열고, 그 테마가 적용된 것을 확인한 뒤 페이지 전체를 filePath에 저장한다.
export async function captureShot(page: Page, shot: Shot, filePath: string) {
  await page.setViewportSize(shot.viewport);
  await page.addInitScript(([storageKey, theme]) => localStorage.setItem(storageKey, theme), [
    THEME_STORAGE_KEY,
    shot.theme,
  ] as const);

  const response = await page.goto(shot.routePath);

  expect(response?.ok(), `${shot.routePath} 응답 상태 ${response?.status()}`).toBe(true);
  await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${shot.theme}\\b`));
  // 데이터를 API에서 읽으므로 요청이 잠잠해질 때까지 기다린다. 끝나지 않는 연결이 있으면 5초 뒤에 찍는다.
  await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => undefined);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: filePath, fullPage: true, animations: 'disabled' });
}
