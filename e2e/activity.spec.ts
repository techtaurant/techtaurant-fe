import { type Browser, expect, type Page, test } from '@playwright/test';

import { waitForAppReady } from './common/app-ready';
import { followUser } from './common/follow';
import { getMyUserId, loginAsMember } from './common/member';
import { createUniqueName } from './common/unique-name';

async function openActivity(browser: Browser, page: Page) {
  const member = page.context();
  await loginAsMember(member, createUniqueName('김하나'));
  const follower = await browser.newContext();
  const name = createUniqueName('프론트준');
  await loginAsMember(follower, name);
  const id = await getMyUserId(follower);
  await followUser(follower, await getMyUserId(member));
  await follower.close();

  await page.goto('/activity');
  await waitForAppReady(page);
  const row = page.getByRole('listitem').filter({ hasText: name });
  await expect(row).toBeVisible();
  return { row, id };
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
