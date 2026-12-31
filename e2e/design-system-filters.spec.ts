import { expect, test } from '@playwright/test';

import { waitForAppReady } from './common/app-ready';
import { loginAsMember } from './common/member';
import { createUniqueName } from './common/unique-name';

const FILTER_SCREENS = [{ route: '/activity', groupName: '알림 종류', scrollsHorizontally: true }] as const;

for (const theme of ['dark', 'light'] as const) {
  for (const width of [390, 1440]) {
    test(`${theme} ${width}px에서 방과 활동 필터의 간격과 포커스 링이 같다`, async ({ page }) => {
      await loginAsMember(page.context(), createUniqueName('김하나'));
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await page.addInitScript((theme) => localStorage.setItem('theme', theme), theme);

      for (const { route, groupName, scrollsHorizontally } of FILTER_SCREENS) {
        await test.step(groupName, async () => {
          await page.goto(route);
          await waitForAppReady(page);
          await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme}\\b`));
          const filters = page.getByRole('group', { name: groupName });
          const selected = filters.getByRole('button', { pressed: true });
          const nextChip = filters.getByRole('button').nth(1);

          await expect(filters).toHaveCSS('column-gap', '8px');
          await expect(filters).toHaveCSS('row-gap', '8px');
          await expect(selected).toHaveCSS('height', width === 390 ? '44px' : '36px');

          await selected.focus();
          await page.keyboard.press('ArrowRight');

          await expect(nextChip).toBeFocused();
          await expect(nextChip).toHaveCSS('box-shadow', /0px 0px 0px 3px/);
          await expect(nextChip).toHaveCSS('--ring', theme === 'dark' ? '#fff' : '#121212');
          await expect(selected).toHaveAttribute('aria-pressed', 'true');

          if (scrollsHorizontally) {
            const ringClearance = await filters.evaluate((group) => {
              const frame = group.parentElement!.getBoundingClientRect();
              const chips = group.getBoundingClientRect();
              return Math.min(chips.top - frame.top, frame.bottom - chips.bottom);
            });
            expect(ringClearance).toBeGreaterThanOrEqual(3);
          }
        });
      }
    });
  }
}
