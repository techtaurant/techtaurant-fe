import { type Browser, expect, type Page, test } from '@playwright/test';

import { waitForAppReady } from './common/app-ready';
import { followUser } from './common/follow';
import { getMyUserId, loginAsMember } from './common/member';
import { publishPost } from './common/post';
import { createUniqueName } from './common/unique-name';

async function createFollower(browser: Browser, memberId: string, name: string) {
  const follower = await browser.newContext();
  try {
    await loginAsMember(follower, name);
    await followUser(follower, memberId);
    return await getMyUserId(follower);
  } finally {
    await follower.close();
  }
}

async function openActivity(browser: Browser, page: Page, otherFollower?: string) {
  const member = page.context();
  await loginAsMember(member, createUniqueName('김하나'));
  const memberId = await getMyUserId(member);
  const name = createUniqueName('프론트준');
  const id = await createFollower(browser, memberId, name);
  if (otherFollower) await createFollower(browser, memberId, otherFollower);

  await page.goto('/activity');
  await waitForAppReady(page);
  const row = page.getByRole('listitem').filter({ hasText: name });
  await expect(row).toBeVisible();
  return { row, id, name };
}

async function preparePostNotifications(browser: Browser, page: Page, count: number) {
  const author = await browser.newContext();
  const name = createUniqueName('글쓴이');
  try {
    await loginAsMember(page.context(), createUniqueName('독자'));
    await loginAsMember(author, name);
    await followUser(page.context(), await getMyUserId(author));
    for (let index = 0; index < count; index++) {
      await publishPost(author, { title: createUniqueName('새 글'), content: '본문', tags: ['e2e'] });
    }
  } finally {
    await author.close();
  }
  return name;
}

function getChip(page: Page, name: string) {
  return page.getByRole('group', { name: '알림 종류' }).getByRole('button', { name, exact: true });
}

const BRAND_GREEN = 'rgb(30, 215, 96)';

async function countGreenFills(page: Page) {
  return page.getByTestId('app-shell-content').evaluate((content, green) => {
    return [...content.querySelectorAll('*')].filter((element) => getComputedStyle(element).backgroundColor === green)
      .length;
  }, BRAND_GREEN);
}

for (const { width, height, navigationName } of [
  { width: 1440, height: 900, navigationName: '주 메뉴' },
  { width: 390, height: 844, navigationName: '하단 메뉴' },
]) {
  test.describe(`활동 화면 (${width}px)`, () => {
    test.use({ viewport: { width, height } });

    test('열면 안 읽은 알림에 그린 점을 두고 읽음으로 저장하며, 다시 열면 점이 없다', async ({ browser, page }) => {
      const otherName = createUniqueName('페리스');
      const { name } = await openActivity(browser, page, otherName);
      const rows = getActivityRows(page).filter({ hasText: new RegExp(`${name}|${otherName}`) });
      const dots = rows.getByTestId('activity-unread-dot');

      await expect(rows).toHaveCount(2);
      await expect(dots).toHaveCount(2);
      expect(await countGreenFills(page)).toBe(2);
      const requests = await page.requests();
      await requests
        .find((request) => request.method() === 'PATCH' && request.url().endsWith('/api/notifications/read-all'))
        ?.response();

      await page.reload();
      await waitForAppReady(page);
      await expect(rows).toHaveCount(2);
      await expect(dots).toHaveCount(0);
    });

    test('활동 화면을 열면 내비게이션의 활동 점 배지가 꺼지고, 새로고침과 다른 화면 이동 뒤에도 꺼져 있다', async ({
      browser,
      page,
    }) => {
      await loginAsMember(page.context(), createUniqueName('김하나'));
      const name = createUniqueName('프론트준');
      await createFollower(browser, await getMyUserId(page.context()), name);
      await page.goto('/');
      const navigation = page.getByRole('navigation', { name: navigationName });
      const activityDot = navigation.getByTestId('unread-dot-activity');
      const row = getActivityRows(page).filter({ hasText: name });
      await expect(activityDot).toBeVisible();

      await navigation.getByRole('link', { name: /^활동/ }).click();
      await expect(page).toHaveURL(/\/activity$/);
      await expect(row).toBeVisible();
      await expect(activityDot).toHaveCount(0);
      await expect(navigation.getByRole('link', { name: '활동', exact: true })).toBeVisible();

      const waitForUnreadCount = () =>
        page.waitForResponse(
          (response) =>
            response.request().method() === 'GET' &&
            response.url().endsWith('/api/notifications/unread-count') &&
            response.ok(),
        );
      await Promise.all([waitForUnreadCount(), page.reload()]);
      await expect(row).toBeVisible();
      await expect(activityDot).toHaveCount(0);

      await navigation.getByRole('link', { name: /^검색/ }).click();
      await expect(page).toHaveURL(/\/search$/);
      await Promise.all([waitForUnreadCount(), page.goto('/')]);
      await waitForAppReady(page);
      await expect(navigation.getByRole('link', { name: '활동', exact: true })).toBeVisible();
      await expect(activityDot).toHaveCount(0);
    });

    test('칩을 누르면 ?tab=이 바뀌고 그 종류의 알림만 보이며, 행은 대상 화면 링크다', async ({ browser, page }) => {
      const { row, id, name } = await openActivity(browser, page);

      await getChip(page, '답글').click();
      await expect(page).toHaveURL(/\/activity\?tab=reply$/);
      await expect(page.getByText('답글 알림이 아직 없어요', { exact: true })).toBeVisible();
      await expect(row).toHaveCount(0);

      await getChip(page, '팔로우').click();
      await expect(page).toHaveURL(/\/activity\?tab=follow$/);
      await expect(getChip(page, '팔로우')).toHaveAttribute('aria-pressed', 'true');
      await expect(row).toBeVisible();
      await expect(row.getByRole('link')).toHaveAttribute('href', `/users/${id}`);

      await getChip(page, '전체').click();
      await expect(page).toHaveURL(/\/activity$/);
      await expect(page.getByRole('list', { name: '전체 알림' })).toContainText(name);
      await expect(row).toBeVisible();
    });

    test('칩 줄만 가로로 스크롤되고, 주소로 연 탭의 칩이 화면 안에 보인다', async ({ page }) => {
      await loginAsMember(page.context(), createUniqueName('김하나'));
      await page.goto('/activity?tab=agent');
      await waitForAppReady(page);
      const agent = getChip(page, '에이전트');
      await expect(agent).toHaveAttribute('aria-pressed', 'true');

      const pageScrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(pageScrollWidth).toBeLessThanOrEqual(width);
      await expect(agent).toBeInViewport({ ratio: 1 });
    });
  });
}

for (const width of [1440, 390]) {
  test.describe(`${width}px`, () => {
    test.use({ viewport: { width, height: 844 } });
    test('팔로우 알림 행을 누르면 보낸 사람의 프로필로 간다', async ({ browser, page }) => {
      const { row, id } = await openActivity(browser, page);
      await expect(row.getByRole('link')).toBeVisible();
      await row.getByRole('link').click();
      await expect(page).toHaveURL(`/users/${id}`);
    });

    test('다음 알림을 다시 읽는 동안과 재실패·성공 뒤에도 스무 번째 행이 움직이지 않는다', async ({
      browser,
      page,
    }) => {
      await preparePostNotifications(browser, page, 25);
      const retries = ['재실패', '스크롤 후 재실패', '성공'].map((result) => ({
        result,
        response: Promise.withResolvers<void>(),
      }));
      let requests = 0;
      await page.route(
        (url) => url.pathname === '/api/notifications' && url.searchParams.has('cursor'),
        async (route) => {
          if (route.request().method() !== 'GET') return route.continue();
          const attempt = ++requests;
          const retry = retries[attempt - 2];
          if (retry) await retry.response.promise;
          if (retry?.result === '성공') return route.continue();
          return route.fulfill({ status: 500, body: '' });
        },
      );

      await page.goto('/activity');
      await waitForAppReady(page);
      const rows = getActivityRows(page);
      await expect(rows).toHaveCount(20);
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      const scrollToEnd = () => page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await scrollToEnd();
      const retry = page.getByRole('button', { name: '다시 시도', exact: true });
      await expect(retry).toBeVisible();
      await scrollToEnd();
      const loading = page.getByRole('status', { name: '알림을 불러오는 중' });
      const rowTop = () => rows.nth(19).evaluate((row) => row.getBoundingClientRect().top);
      const before = await rowTop();
      expect(requests).toBe(1);

      for (const [index, { result, response }] of retries.entries()) {
        let expectedTop = before;
        try {
          await retry.press('Enter');
          await expect(loading).toBeVisible();
          await expect.poll(() => requests).toBe(index + 2);
          expect(Math.abs((await rowTop()) - before)).toBeLessThanOrEqual(1);
          if (result === '스크롤 후 재실패') {
            await page.evaluate(() => window.scrollBy(0, -window.innerHeight / 2));
            expectedTop = await rowTop();
            expect(expectedTop).toBeGreaterThan(before + 1);
          }
          await page.evaluate(async () => {
            const transitions = document.getAnimations().filter((animation) => animation instanceof CSSTransition);
            await Promise.allSettled(transitions.map((transition) => transition.finished));
          });
        } finally {
          response.resolve();
        }

        await expect(loading).toBeHidden();
        if (result === '성공') await expect(rows).toHaveCount(25);
        else await expect(retry).toBeVisible();
        expect(Math.abs((await rowTop()) - expectedTop)).toBeLessThanOrEqual(1);
        expect(requests).toBe(index + 2);
        await expect(result === '성공' ? rows.nth(20).getByRole('link').first() : retry).toBeFocused();
        if (result === '스크롤 후 재실패') await scrollToEnd();
      }
    });

    test('맞팔로우하면 그 행이 맞팔로우함으로 바뀌고 팔로우가 저장되며, 새로고침 뒤에도 그대로다', async ({
      browser,
      page,
    }) => {
      const otherName = createUniqueName('페리스');
      const { row, name } = await openActivity(browser, page, otherName);
      const otherRow = page.getByRole('listitem').filter({ hasText: otherName });
      await expect(otherRow).toBeVisible();
      const button = row.getByRole('button', { name: `${name} 님 맞팔로우`, exact: true });
      await expect(button).toBeVisible();

      await button.click();

      const result = row.getByTestId('activity-action-result');
      const otherButton = otherRow.getByRole('button', { name: `${otherName} 님 맞팔로우`, exact: true });
      await expect(result).toHaveText('맞팔로우함');
      await expect(page.getByText(`${name} 님을 맞팔로우했어요`, { exact: true })).toBeVisible();
      await expect(otherButton).toBeVisible();
      await expect(page).toHaveURL('/activity');

      await page.reload();
      await waitForAppReady(page);
      await expect(result).toHaveText('맞팔로우함');
      await expect(button).toHaveCount(0);
      await expect(otherButton).toBeVisible();
    });
  });
}

test.describe('1440px', () => {
  test.use({ viewport: { width: 1440, height: 900 } });
  test('버튼이 없는 자리(아바타)를 눌러도 행의 대상 화면으로 간다', async ({ browser, page }) => {
    const { row, id } = await openActivity(browser, page);
    const badge = row.getByTestId('activity-type-badge');
    await expect(badge).toBeVisible();
    const box = await badge.boundingBox();
    expect(box).not.toBeNull();
    await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
    await expect(page).toHaveURL(`/users/${id}`);
  });
});

function getActivityRows(page: Page) {
  return page.getByTestId('app-shell-content').getByRole('listitem');
}

test.describe('활동 화면 (모바일 390px 하단 탭)', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('마지막 알림 행이 하단 탭에 가려지지 않는다', async ({ browser, page }) => {
    const name = await preparePostNotifications(browser, page, 12);
    await page.goto('/activity');
    await waitForAppReady(page);
    await expect(getActivityRows(page).first()).toBeVisible();
    await expect(getActivityRows(page).filter({ hasText: name })).toHaveCount(12);

    const lastRow = getActivityRows(page).last();
    await lastRow.scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));

    const lastRowBox = await lastRow.boundingBox();
    const tabBarBox = await page.getByRole('navigation', { name: '하단 메뉴' }).boundingBox();
    expect(lastRowBox && tabBarBox && lastRowBox.y + lastRowBox.height <= tabBarBox.y).toBe(true);
  });
});
