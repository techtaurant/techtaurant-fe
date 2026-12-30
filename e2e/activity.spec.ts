import { type Browser, expect, type Page, test } from '@playwright/test';

import { waitForAppReady } from './common/app-ready';
import { followUser } from './common/follow';
import { getMyUserId, loginAsMember } from './common/member';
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

for (const width of [1440, 390]) {
  test.describe(`${width}px`, () => {
    test.use({ viewport: { width, height: 844 } });
    test('팔로우 알림 행을 누르면 보낸 사람의 프로필로 간다', async ({ browser, page }) => {
      const { row, id } = await openActivity(browser, page);
      await expect(row.getByRole('link')).toBeVisible();
      await row.getByRole('link').click();
      await expect(page).toHaveURL(`/users/${id}`);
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
