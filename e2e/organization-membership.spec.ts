import { type Browser, expect, type Page, test } from '@playwright/test';

import { waitForAppReady } from './common/app-ready';
import { loginAsMember } from './common/member';
import { createOrganization } from './common/organization';
import { createUniqueName } from './common/unique-name';

const BRAND_GREEN = 'rgb(30, 215, 96)';

function countGreenFilledElements(page: Page) {
  return page.evaluate(
    (green) =>
      [...document.querySelectorAll('body *')].filter((element) => getComputedStyle(element).backgroundColor === green)
        .length,
    BRAND_GREEN,
  );
}

const viewports = [
  { name: '데스크톱 1440px', width: 1440, height: 900 },
  { name: '모바일 390px', width: 390, height: 844 },
];

// 화면을 보는 사람과 다른 회원이 만들어, 보는 사람은 그 조직의 멤버가 아니다.
async function createOrganizationAsAnotherMember(browser: Browser, name: string) {
  const adminContext = await browser.newContext();
  await loginAsMember(adminContext, createUniqueName('김디비'));
  const organizationId = await createOrganization(adminContext, { name });
  await adminContext.close();
  return organizationId;
}

for (const viewport of viewports) {
  test.describe(`조직 가입과 초대 응답 (${viewport.name})`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    test('조직을 팔로우하면 팔로잉 피드 안내 토스트와 함께 팔로워 수가 늘고, 새로고침 뒤에도 유지되며 취소할 수 있다', async ({
      browser,
      context,
      page,
    }) => {
      const name = createUniqueName('길드');
      const organizationId = await createOrganizationAsAnotherMember(browser, name);
      await loginAsMember(context, createUniqueName('이독자'));
      await page.goto(`/orgs/${organizationId}`);
      await waitForAppReady(page);
      await expect(page.getByText('팔로워 0명')).toBeVisible();

      const followButton = page.getByRole('button', { name: '팔로우', exact: true });
      await expect(followButton).toHaveAttribute('aria-pressed', 'false');
      const followButtonBox = await followButton.boundingBox();
      expect(followButtonBox?.height).toBeGreaterThanOrEqual(viewport.width < 768 ? 48 : 40);
      await followButton.click();

      await expect(page.getByText(`${name} 팔로우를 시작했어요. 새 글이 팔로잉 피드에 보여요`)).toBeVisible();
      await expect(page.getByRole('button', { name: '팔로잉' })).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByText('팔로워 1명')).toBeVisible();

      await page.reload();
      await waitForAppReady(page);
      await expect(page.getByText('팔로워 1명')).toBeVisible();
      await expect(page.getByRole('button', { name: '팔로잉' })).toHaveAttribute('aria-pressed', 'true');
      await page.getByRole('button', { name: '팔로잉' }).click();

      await expect(page.getByText(`${name} 팔로우를 취소했어요`)).toBeVisible();
      await expect(page.getByText('팔로워 0명')).toBeVisible();
      await expect(followButton).toHaveAttribute('aria-pressed', 'false');
    });

    test('가입 요청 받는 조직은 그린 가입 요청 하나를 엄지가 닿는 곳에 보이고, 요청과 취소가 새로고침 뒤에도 유지된다', async ({
      browser,
      context,
      page,
    }) => {
      const organizationId = await createOrganizationAsAnotherMember(browser, createUniqueName('길드'));
      await loginAsMember(context, createUniqueName('이독자'));
      await page.goto(`/orgs/${organizationId}`);
      await waitForAppReady(page);
      await expect(page.getByTestId('organization-join-policy')).toHaveText('가입 요청 받는 중');

      const joinRequestButton = page.getByRole('button', { name: '가입 요청', exact: true });
      await expect(joinRequestButton).toHaveCSS('background-color', BRAND_GREEN);
      expect(await countGreenFilledElements(page)).toBe(1);
      const joinRequestBox = await joinRequestButton.boundingBox();
      expect(joinRequestBox?.height).toBeGreaterThanOrEqual(viewport.width < 768 ? 48 : 40);
      if (viewport.width < 768) {
        const tabBarBox = await page.getByRole('navigation', { name: '하단 메뉴' }).boundingBox();
        expect((joinRequestBox?.y ?? 0) + (joinRequestBox?.height ?? 0)).toBeLessThanOrEqual(tabBarBox?.y ?? 0);
      }

      await joinRequestButton.click();
      await page.getByRole('dialog').getByRole('button', { name: '요청 보내기' }).click();

      await expect(page.getByText('가입을 요청했어요. 관리자가 승인하면 알려 드려요', { exact: true })).toBeVisible();
      const cancelButton = page.getByRole('button', { name: '가입 요청 취소' });
      await expect(cancelButton).toHaveAccessibleDescription(/가입을 요청했어요. 관리자가 승인하면 알려 드려요./);
      await expect.poll(() => countGreenFilledElements(page)).toBe(0);

      await page.reload();
      await waitForAppReady(page);
      await cancelButton.click();

      await expect(page.getByText('가입 요청을 취소했어요')).toBeVisible();
      await expect(joinRequestButton).toBeVisible();

      await page.reload();
      await waitForAppReady(page);
      await expect(joinRequestButton).toBeVisible();
    });
  });
}
