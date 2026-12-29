import { expect, type Page, test } from '@playwright/test';

import { waitForAppReady } from './common/app-ready';
import { loginAsMember } from './common/member';
import { publishPost } from './common/post';
import { createRoom } from './common/room';
import { createUniqueName } from './common/unique-name';

const GUIDE = '방은 글의 태그로 만들어져요. 글에 새 태그를 붙이면 새 방이 생겨요.';

function roomLinks(page: Page) {
  return page.getByRole('navigation', { name: '모든 방' }).getByRole('link');
}

function searchBox(page: Page) {
  return page.getByRole('searchbox', { name: '이름이나 태그로 찾기' });
}

test.describe('방 목록 데스크톱 1440px', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('검색으로 방을 좁히고, 맞는 방이 없으면 빈 상태에서 검색을 지운다', async ({ context, page }) => {
    await loginAsMember(context, createUniqueName('김디비'));
    const roomName = createUniqueName('Kotlin');
    const roomId = await createRoom(context, roomName);
    await createRoom(context, createUniqueName('React'));
    const foundRoomPath = `/rooms/${roomId}`;
    // 방이 많으면 방금 만든 방이 첫 쪽에 없을 수 있어, 어느 방이든 찾은 방이 아닌 줄로 목록이 돌아온 것을 본다.
    const otherRoomLink = page
      .getByRole('navigation', { name: '모든 방' })
      .locator(`a:not([href="${foundRoomPath}"])`)
      .first();
    await page.goto('/rooms');
    await waitForAppReady(page);
    await expect(otherRoomLink).toBeVisible();

    await searchBox(page).fill(roomName.toLowerCase());
    await expect(roomLinks(page)).toHaveCount(1);
    await expect(roomLinks(page)).toHaveAttribute('href', foundRoomPath);
    await expect(roomLinks(page)).toContainText(`#${roomName}`);

    const missingRoomName = createUniqueName('없는방');
    await searchBox(page).fill(missingRoomName);
    await expect(page.getByText(`‘${missingRoomName}’에 맞는 방이 없어요`)).toBeVisible();

    await page.getByRole('button', { name: '검색 지우기' }).click();
    await expect(otherRoomLink).toBeVisible();
    await expect(searchBox(page)).toHaveValue('');
    await expect(searchBox(page)).toBeFocused();
  });
});

test('모바일에서 마지막 방과 안내문까지 스크롤하면 하단 탭에 가리지 않는다 (390px)', async ({ context, page }) => {
  await page.setViewportSize({ width: 390, height: 640 });
  await loginAsMember(context, createUniqueName('김디비'));
  const tagPrefix = createUniqueName('긴목록');
  const tags = Array.from({ length: 8 }, (_, index) => `${tagPrefix}-${index + 1}`);
  await publishPost(context, { title: createUniqueName('방 여덟 개'), content: '방을 만들려고 쓴 글이에요.', tags });
  await page.goto('/rooms');
  await waitForAppReady(page);
  await searchBox(page).fill(tagPrefix);
  await expect(roomLinks(page)).toHaveCount(tags.length);
  const guide = page.getByText(GUIDE);
  await expect(guide).toBeAttached();

  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));

  await expect(guide).toBeInViewport({ ratio: 1 });
  const guideBox = await guide.boundingBox();
  const tabBarBox = await page.getByRole('navigation', { name: '하단 메뉴' }).boundingBox();
  expect((guideBox?.y ?? 0) + (guideBox?.height ?? 0)).toBeLessThanOrEqual(tabBarBox?.y ?? 0);
});
