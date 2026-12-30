import { expect, test } from '@playwright/test';

import { loginAsMember } from './common/member';
import { createUniqueName } from './common/unique-name';

test('로그인하지 않고 만들기 주소를 열면 로그인 안내만 보인다', async ({ page }) => {
  await page.goto('/orgs/new');
  await expect(page.getByRole('heading', { name: '로그인이 필요해요' })).toBeVisible();
  await expect(page.getByRole('main').getByRole('button', { name: '로그인' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: '이름' })).toHaveCount(0);
});

for (const width of [1440, 390]) {
  test.describe(`${width}px`, () => {
    test.use({ viewport: { width, height: 844 } });

    test('조직을 만들면 관리자로 새 조직 화면에 들어간다', async ({ page, context }) => {
      await loginAsMember(context, createUniqueName('관리자'));
      const name = createUniqueName('운영 DB 길드');
      await page.goto('/orgs/new');
      await expect(page.getByRole('heading', { level: 1, name: '조직 만들기' })).toBeVisible();
      await page.getByRole('textbox', { name: '이름' }).fill(name);
      const save = page.getByRole('button', { name: '저장', exact: true });
      await expect(save).toBeInViewport({ ratio: 1 });
      await save.click();
      await expect(page).toHaveURL(/\/orgs\/[0-9a-f-]{36}$/);
      await expect(page.getByRole('heading', { level: 1, name, exact: true })).toBeVisible();
      await expect(page.getByTestId('organization-viewer-role')).toHaveText('내 역할 관리자');
    });
  });
}
