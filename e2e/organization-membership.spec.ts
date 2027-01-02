import { type Browser, type BrowserContext, expect, type Page, test } from '@playwright/test';

import { waitForAppReady } from './common/app-ready';
import { loginAsMember } from './common/member';
import { createOrganization, inviteOrganizationMember } from './common/organization';
import { createUniqueName } from './common/unique-name';

const INVITE_ONLY_REASON = '초대받은 사람만 들어올 수 있는 조직이에요.';
const LAST_ADMIN_REASON = '마지막 관리자라 조직을 나갈 수 없어요. 다른 멤버가 관리자가 된 뒤에 나갈 수 있어요.';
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

async function openInvitedOrganization(browser: Browser, context: BrowserContext, page: Page, search = '') {
  const admin = await browser.newContext();
  const inviter = createUniqueName('코틀린김');
  const name = createUniqueName('코틀린 서울');
  try {
    await loginAsMember(admin, inviter);
    const reader = createUniqueName('이독자');
    await loginAsMember(context, reader);
    const id = await createOrganization(admin, { name, isAcceptingJoinRequests: false });
    await inviteOrganizationMember(admin, context, id);
    await page.goto(`/orgs/${id}${search}`);
    await waitForAppReady(page);
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
    return { name, inviter, reader };
  } finally {
    await admin.close();
  }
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

    test('초대받은 조직은 머리 아래 초대 배너로 수락하고, 멤버가 된 뒤 확인을 거쳐 나가며 새로고침 뒤에도 유지된다', async ({
      browser,
      context,
      page,
    }) => {
      const { name, inviter, reader } = await openInvitedOrganization(browser, context, page, '?tab=members');

      const inviteBanner = page.getByRole('region', { name: '조직 초대' });
      await expect(inviteBanner).toContainText(`${inviter}님이 이 조직에 초대했어요 · 방금 전`);
      const headerBox = await page.locator('header', { has: page.getByRole('heading', { level: 1 }) }).boundingBox();
      const bannerBox = await inviteBanner.boundingBox();
      expect(bannerBox?.y ?? 0).toBeGreaterThanOrEqual((headerBox?.y ?? 0) + (headerBox?.height ?? 0));
      await expect(inviteBanner.getByRole('button', { name: '수락' })).toHaveCSS('background-color', BRAND_GREEN);
      expect(await countGreenFilledElements(page)).toBe(1);
      await expect(page.getByRole('button', { name: '초대로만 가입' })).toHaveCount(0);
      for (const answerButton of await inviteBanner.getByRole('button').all()) {
        const answerBox = await answerButton.boundingBox();
        expect(answerBox?.height).toBeGreaterThanOrEqual(viewport.width < 768 ? 48 : 40);
      }

      await inviteBanner.getByRole('button', { name: '수락' }).click();

      await expect(page.getByText(`${name} 멤버가 됐어요`)).toBeVisible();
      await expect(inviteBanner).toHaveCount(0);
      await expect(page.getByTestId('organization-viewer-role')).toHaveText('내 역할 멤버');

      await page.reload();
      await waitForAppReady(page);
      await expect(page.getByTestId('organization-viewer-role')).toHaveText('내 역할 멤버');

      const members = page.getByRole('list', { name: '조직 멤버' });
      const myLink = members.getByRole('link', { name: new RegExp(reader) });
      await expect(myLink).toBeVisible();

      await page.getByRole('button', { name: '나가기' }).click();
      const leaveDialog = page.getByRole('alertdialog', { name: `${name}에서 나갈까요?` });
      await expect(leaveDialog).toBeVisible();
      await leaveDialog.getByRole('button', { name: '나가기' }).click();

      await expect(page.getByText(`${name}에서 나왔어요`)).toBeVisible();
      await expect(leaveDialog).toHaveCount(0);
      await expect(page.getByTestId('organization-viewer-role')).toHaveCount(0);
      await expect(page.getByRole('button', { name: '초대로만 가입' })).toBeDisabled();
      await page.reload();
      await waitForAppReady(page);
      await expect(page.getByTestId('organization-viewer-role')).toHaveCount(0);
      await expect(members.getByRole('link', { name: new RegExp(inviter) })).toBeVisible();
      await expect(myLink).toHaveCount(0);
      await expect(page.getByRole('button', { name: '초대로만 가입' })).toBeDisabled();
    });

    test('마지막 관리자는 나가기가 비활성이고 이유를 글자와 버튼 설명으로 보인다', async ({ context, page }) => {
      await loginAsMember(context, createUniqueName('관리자'));
      const id = await createOrganization(context, { name: createUniqueName('길드') });
      await page.goto(`/orgs/${id}`);
      await waitForAppReady(page);

      const leaveButton = page.getByRole('button', { name: '나가기' });
      await expect(leaveButton).toBeDisabled();
      await expect(leaveButton).toHaveAccessibleDescription(LAST_ADMIN_REASON);
      await expect(page.getByText(LAST_ADMIN_REASON)).toBeVisible();
      await expect(page.getByRole('alertdialog')).toHaveCount(0);
      const hasHorizontalScroll = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      expect(hasHorizontalScroll).toBe(false);
    });

    test('초대를 거절하면 초대 전용 조직이라 이유가 설명으로 붙은 비활성 버튼이 보이고, 새로고침 뒤에도 유지된다', async ({
      browser,
      context,
      page,
    }) => {
      await openInvitedOrganization(browser, context, page);

      const inviteBanner = page.getByRole('region', { name: '조직 초대' });
      await expect(inviteBanner).toBeVisible();
      await inviteBanner.getByRole('button', { name: '거절' }).click();

      await expect(page.getByText('초대를 거절했어요')).toBeVisible();
      await expect(inviteBanner).toHaveCount(0);
      const inviteOnlyButton = page.getByRole('button', { name: '초대로만 가입' });
      await expect(inviteOnlyButton).toBeDisabled();
      await expect(inviteOnlyButton).toHaveAccessibleDescription(INVITE_ONLY_REASON);

      await page.reload();
      await waitForAppReady(page);
      await expect(inviteBanner).toHaveCount(0);
      await expect(inviteOnlyButton).toBeDisabled();
      await expect(inviteOnlyButton).toHaveAccessibleDescription(INVITE_ONLY_REASON);
      await expect(page.getByText(INVITE_ONLY_REASON)).toBeVisible();
      expect(await countGreenFilledElements(page)).toBe(0);
    });
  });
}
