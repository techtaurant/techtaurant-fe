import { expect, test } from '@playwright/test';

import { loginAsMember } from './common/member';
import { createOrganization } from './common/organization';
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

    test('관리자가 가입 요청 받기를 끄면 조직 화면이 초대로만 가입으로 바뀐다', async ({ page, context }) => {
      // Given
      await loginAsMember(context, createUniqueName('관리자'));
      const id = await createOrganization(context, { name: createUniqueName('운영 DB 길드') });
      await page.goto(`/orgs/${id}`);
      const policy = page.getByTestId('organization-join-policy');
      await expect(policy).toHaveText('가입 요청 받는 중');

      // When
      await page.getByRole('link', { name: '조직 수정' }).click();
      const toggle = page.getByRole('switch', { name: '가입 요청 받기' });
      await expect(toggle).toBeChecked();
      await toggle.click();
      await page.getByRole('button', { name: '저장', exact: true }).click();

      // Then
      await expect(page).toHaveURL(`/orgs/${id}`);
      await expect(policy).toHaveText('초대로만 가입');
      await page.reload();
      await expect(policy).toHaveText('초대로만 가입');
    });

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
