import { expect, type Locator, test } from '@playwright/test';

import { getMyUserId, loginAsMember } from './common/member';
import { createOrganization } from './common/organization';
import { createUniqueName } from './common/unique-name';

const BRAND_GREEN = 'rgb(30, 215, 96)';

const viewports = [
  { name: '데스크톱 1440px', width: 1440, height: 900 },
  { name: '모바일 390px', width: 390, height: 844 },
];

async function countGreenFilledElements(container: Locator) {
  return container.evaluate(
    (element, green) =>
      [element, ...element.querySelectorAll('*')].filter((node) => getComputedStyle(node).backgroundColor === green)
        .length,
    BRAND_GREEN,
  );
}

for (const viewport of viewports) {
  test.describe(`프로필 머리 (${viewport.name})`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    test('내 프로필: 프로필 편집 버튼만 있고 그린 채움이 없다', async ({ context, page }) => {
      const myName = createUniqueName('김디비');
      const organizationName = createUniqueName('길드');
      await loginAsMember(context, myName);
      const organizationId = await createOrganization(context, { name: organizationName });

      await page.goto(`/users/${await getMyUserId(context)}`);

      const profileContent = page.getByTestId('app-shell-content');
      await expect(profileContent.getByRole('heading', { level: 1, name: myName })).toBeVisible();
      await expect(page.getByTestId('profile-follower-count')).toHaveText('팔로워 0명');
      await expect(page.getByRole('button', { name: '프로필 편집' })).toBeVisible();
      await expect(page.getByRole('button', { name: /^(팔로우|팔로잉|차단)$/ })).toHaveCount(0);
      await expect(page.getByRole('link', { name: '언급하기' })).toHaveCount(0);
      const organizationLinks = page.getByRole('list', { name: '소속 조직' }).getByRole('link');
      await expect(organizationLinks.filter({ hasText: organizationName })).toHaveAttribute(
        'href',
        `/orgs/${organizationId}`,
      );
      expect(await countGreenFilledElements(profileContent)).toBe(0);
    });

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
