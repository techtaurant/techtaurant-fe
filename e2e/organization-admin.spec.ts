import { type Browser, type BrowserContext, expect, type Page, test } from '@playwright/test';

import { requestApi } from './common/api';
import { waitForAppReady } from './common/app-ready';
import { loginAsMember } from './common/member';
import { createOrganization, requestToJoinOrganization } from './common/organization';
import { createUniqueName } from './common/unique-name';

// 브랜드 그린 #1ED760
const BRAND_GREEN = 'rgb(30, 215, 96)';
const MIN_TOUCH_TARGET = 44;
const INVITE_GUIDE =
  '이름이나 아이디로 찾아 고른 뒤 초대를 보내요. 이미 멤버이거나 초대·가입 요청이 있는 사람은 목록에 없어요.';

const viewports = [
  { name: '데스크톱 1440px', width: 1440, height: 900 },
  { name: '모바일 390px', width: 390, height: 844 },
];

function getJoinRequestItems(page: Page) {
  return page.getByRole('list', { name: '기다리는 가입 요청' }).getByRole('listitem');
}

function getInviteInput(page: Page) {
  return page.getByRole('combobox', { name: '멤버 초대' });
}

function countGreenFilledElementsInTabPanel(page: Page) {
  return page.evaluate(
    (green) =>
      [...document.querySelectorAll('[role="tabpanel"] *')].filter(
        (element) => getComputedStyle(element).backgroundColor === green,
      ).length,
    BRAND_GREEN,
  );
}

async function createInvitee(browser: Browser) {
  const invitee = await browser.newContext();
  try {
    await loginAsMember(invitee, createUniqueName('솔로'));
    return await requestApi<{ name: string; handle: string }>(invitee, 'GET', '/api/users/me');
  } finally {
    await invitee.close();
  }
}

async function requestMembership(browser: Browser, id: string, label: string, message?: string) {
  const applicant = await browser.newContext();
  try {
    await loginAsMember(applicant, createUniqueName(label));
    await requestToJoinOrganization(applicant, id, message);
    return await requestApi<{ name: string; handle: string }>(applicant, 'GET', '/api/users/me');
  } finally {
    await applicant.close();
  }
}

async function openRequests(browser: Browser, context: BrowserContext, page: Page) {
  await loginAsMember(context, createUniqueName('관리자'));
  const id = await createOrganization(context, { name: createUniqueName('길드') });
  const other = await requestMembership(browser, id, '프론트준');
  const latest = await requestMembership(browser, id, '페리스', '같이 쓰고 싶어요.');
  await page.goto(`/orgs/${id}?tab=requests`);
  await waitForAppReady(page);
  return { latest, other };
}

for (const viewport of viewports) {
  test.describe(`조직 가입 요청 관리 (${viewport.name})`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    test('승인하면 멤버 탭에 멤버로 보이고, 새로고침 뒤에도 유지된다', async ({ browser, context, page }) => {
      const { latest, other } = await openRequests(browser, context, page);

      await expect(getJoinRequestItems(page)).toHaveCount(2);
      const first = getJoinRequestItems(page).first();
      await expect(first).toContainText(`@${latest.handle} ·`);
      await expect(first.locator('time')).not.toBeEmpty();
      await expect(first).toContainText('같이 쓰고 싶어요.');
      await page.getByRole('button', { name: `${latest.name} 님 가입 요청 승인` }).click();

      await expect(page.getByText(`${latest.name} 님이 멤버가 됐어요`)).toBeVisible();
      await expect(getJoinRequestItems(page)).toHaveCount(1);
      await expect(getJoinRequestItems(page)).toContainText(other.name);
      await page.getByRole('tab', { name: '멤버' }).click();
      const member = page.getByRole('list', { name: '조직 멤버' }).getByRole('link').filter({ hasText: latest.name });
      await expect(member).toContainText(`${latest.name}역할 멤버@${latest.handle}`);

      await page.reload();
      await waitForAppReady(page);
      await expect(member).toContainText('역할 멤버');
      await page.getByRole('tab', { name: '가입 요청' }).click();
      await expect(getJoinRequestItems(page)).toHaveCount(1);
      await expect(getJoinRequestItems(page)).toContainText(other.name);
    });

    test('거절은 확인을 거쳐 요청만 빼고, 모두 처리하면 빈 상태의 멤버 초대하기로 멤버 탭에 간다', async ({
      browser,
      context,
      page,
    }) => {
      const { latest, other } = await openRequests(browser, context, page);

      await page.getByRole('button', { name: `${other.name} 님 가입 요청 거절` }).click();
      const dialog = page.getByRole('alertdialog', { name: `${other.name} 님의 가입 요청을 거절할까요?` });
      await dialog.getByRole('button', { name: '거절' }).click();

      await expect(page.getByText(`${other.name} 님의 가입 요청을 거절했어요`)).toBeVisible();
      await expect(dialog).toHaveCount(0);
      await expect(getJoinRequestItems(page)).toHaveCount(1);
      await page.reload();
      await waitForAppReady(page);
      await expect(getJoinRequestItems(page)).toHaveCount(1);
      await page.getByRole('button', { name: `${latest.name} 님 가입 요청 승인` }).click();
      await expect(page.getByText('기다리는 가입 요청이 없어요')).toBeVisible();
      await expect(
        page.getByText('새 가입 요청이 오면 여기에 보여요. 함께할 사람을 직접 초대할 수도 있어요.'),
      ).toBeVisible();

      await page.getByRole('link', { name: '멤버 초대하기' }).click();
      await expect(page.getByRole('tab', { name: '멤버' })).toHaveAttribute('aria-selected', 'true');
      await expect.poll(() => new URL(page.url()).searchParams.get('tab')).toBe('members');
      await expect(getInviteInput(page)).toBeVisible();
      const members = page.getByRole('list', { name: '조직 멤버' });
      await expect(members).toContainText(latest.name);
      await expect(members).not.toContainText(other.name);
    });

    test('초대 전용 조직의 관리자에게는 가입 요청을 받지 않는다는 빈 상태가 보인다', async ({ context, page }) => {
      await loginAsMember(context, createUniqueName('관리자'));
      const id = await createOrganization(context, { name: createUniqueName('길드'), isAcceptingJoinRequests: false });
      await page.goto(`/orgs/${id}?tab=requests`);
      await waitForAppReady(page);

      await expect(page.getByRole('tab', { name: '가입 요청' })).toHaveAttribute('aria-selected', 'true');
      await expect(page.getByText('초대로만 가입하는 조직이에요')).toBeVisible();
      await expect(
        page.getByText('이 조직은 가입 요청을 받지 않아요. 함께할 사람은 멤버 탭에서 초대해 주세요.'),
      ).toBeVisible();
      await expect(page.getByRole('link', { name: '멤버 초대하기' })).toHaveAttribute(
        'href',
        `/orgs/${id}?tab=members`,
      );
    });

    test('고른 사람에게 초대를 보내면 대기 중으로 보이고, 새로고침 뒤에도 남으며 후보에서 빠진다', async ({
      browser,
      context,
      page,
    }) => {
      await loginAsMember(context, createUniqueName('관리자'));
      const id = await createOrganization(context, { name: createUniqueName('길드') });
      const person = await createInvitee(browser);
      await page.goto(`/orgs/${id}?tab=members`);
      await waitForAppReady(page);

      const sendInviteButton = page.getByRole('button', { name: '초대 보내기' });
      await expect(sendInviteButton).toBeDisabled();
      await expect(sendInviteButton).toHaveAccessibleDescription(INVITE_GUIDE);

      await getInviteInput(page).fill(person.handle);
      await expect(page.getByRole('option')).toHaveText([`${person.name}@${person.handle}`]);
      await getInviteInput(page).press('ArrowDown');
      await getInviteInput(page).press('Enter');
      await expect(getInviteInput(page)).toHaveValue(person.name);
      await sendInviteButton.click();

      await expect(page.getByText(`${person.name} 님에게 초대를 보냈어요`)).toBeVisible();
      const sentInviteItems = page.getByRole('list', { name: '보낸 초대' }).getByRole('listitem');
      await expect(sentInviteItems).toHaveCount(1);
      await expect(sentInviteItems.first()).toContainText(person.name);
      await expect(sentInviteItems.first()).toContainText('대기 중');

      await page.reload();
      await waitForAppReady(page);
      await expect(sentInviteItems).toHaveCount(1);
      await expect(sentInviteItems.first()).toContainText('@' + person.handle);
      await getInviteInput(page).fill(person.name);
      await expect(page.getByText('이름이나 아이디가 맞는 사람이 없어요.')).toBeVisible();
      await expect(page.getByRole('option')).toHaveCount(0);
    });

    test('요청 행 버튼과 초대 도구는 터치 영역을 지키고, 탭 내용에 그린 채움과 가로 스크롤이 없다', async ({
      browser,
      context,
      page,
    }) => {
      const { latest } = await openRequests(browser, context, page);
      const person = await createInvitee(browser);
      const isMobile = viewport.width < 768;

      // 모바일은 터치 영역 44px, 데스크톱은 MASTER의 알약·아이콘 버튼 40px이다.
      const minButtonHeight = isMobile ? MIN_TOUCH_TARGET : 40;
      const ferrisItem = getJoinRequestItems(page).first();
      const approveBox = await ferrisItem
        .getByRole('button', { name: `${latest.name} 님 가입 요청 승인` })
        .boundingBox();
      const declineBox = await ferrisItem
        .getByRole('button', { name: `${latest.name} 님 가입 요청 거절` })
        .boundingBox();
      expect(approveBox?.height).toBeGreaterThanOrEqual(minButtonHeight);
      expect(declineBox?.height).toBeGreaterThanOrEqual(minButtonHeight);
      expect(declineBox?.width).toBeGreaterThanOrEqual(minButtonHeight);
      // 승인과 거절은 나란히, 거절이 오른쪽이다.
      expect(Math.abs((approveBox?.y ?? 0) - (declineBox?.y ?? 0))).toBeLessThan(1);
      expect(declineBox?.x ?? 0).toBeGreaterThan(approveBox?.x ?? 0);
      expect(await countGreenFilledElementsInTabPanel(page)).toBe(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);

      await page.getByRole('tab', { name: '멤버' }).click();
      await expect(getInviteInput(page)).toBeVisible();
      const inviteInputBox = await page
        .locator('[data-slot="input-group"]', { has: getInviteInput(page) })
        .boundingBox();
      const sendInviteBox = await page.getByRole('button', { name: '초대 보내기' }).boundingBox();
      expect(inviteInputBox?.height).toBeGreaterThanOrEqual(minButtonHeight);
      expect(sendInviteBox?.height).toBeGreaterThanOrEqual(minButtonHeight);
      expect(inviteInputBox?.height).toBe(isMobile ? 48 : 40);
      expect(sendInviteBox?.height).toBe(inviteInputBox?.height);
      if (isMobile) expect(sendInviteBox?.y ?? 0).toBeGreaterThan(inviteInputBox?.y ?? 0);
      else expect(sendInviteBox?.x ?? 0).toBeGreaterThan(inviteInputBox?.x ?? 0);
      await getInviteInput(page).fill(person.name);
      await expect(page.getByRole('option')).toHaveCount(1);
      // 목록은 살짝 커지며 열리므로 열림 애니메이션이 끝날 때까지 기다려 잰다.
      for (const inviteOption of await page.getByRole('option').all()) {
        await expect
          .poll(async () => (await inviteOption.boundingBox())?.height ?? 0)
          .toBeGreaterThanOrEqual(isMobile ? MIN_TOUCH_TARGET : 32);
      }
      await page.keyboard.press('Escape');
      expect(await countGreenFilledElementsInTabPanel(page)).toBe(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
    });
  });
}
