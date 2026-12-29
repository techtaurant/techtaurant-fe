import { expect, test } from '@playwright/test';

const viewports = [
  { name: '데스크톱 1440px', width: 1440, height: 900 },
  { name: '모바일 390px', width: 390, height: 844 },
];

for (const viewport of viewports) {
  test.describe(`프로필 머리 (${viewport.name})`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    test('없는 아이디면 빈 상태와 사람 찾기 버튼을 보인다', { tag: '@no-api' }, async ({ page }) => {
      const response = await page.goto('/users/nobody');

      expect(response?.status()).toBe(404);
      await expect(page.getByRole('heading', { level: 1, name: '사용자를 찾을 수 없어요' })).toBeVisible();
      await expect(page.getByText('주소가 잘못됐거나 없는 사용자예요.')).toBeVisible();
      await page.getByRole('link', { name: '사람 찾기' }).click();
      await expect(page).toHaveURL('/search');
    });
  });
}
