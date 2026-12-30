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
