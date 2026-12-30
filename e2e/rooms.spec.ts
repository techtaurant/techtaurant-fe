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

function roomTitle(page: Page, roomName: string) {
  return page.getByRole('heading', { level: 1, name: `#${roomName}` });
}

// 방이 많으면 첫 쪽에 없을 수 있어 이름으로 찾아 들어간다. 목록으로 돌아오면 검색칸이 비므로 부를 때마다 다시 찾는다.
async function openRoomFromList(page: Page, roomName: string) {
  await searchBox(page).fill(roomName);
  await roomLinks(page)
    .filter({ hasText: `#${roomName}` })
    .click();
  await expect(roomTitle(page, roomName)).toBeVisible();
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

  test('참여와 알림 끄기는 저장돼 새로고침 뒤에도 남는다', async ({ context, page }) => {
    await loginAsMember(context, createUniqueName('김디비'));
    // 방을 연 사람은 저절로 참여한다.
    const roomId = await createRoom(context, createUniqueName('MCP'));
    const joinButton = page.getByRole('button', { name: '참여하기' });
    const muteButton = page.getByRole('button', { name: '알림 끄기' });
    await page.goto(`/rooms/${roomId}`);
    await waitForAppReady(page);

    await page.getByRole('button', { name: '참여 중' }).click();
    await muteButton.click();
    // 알림은 서버가 답한 뒤에 뜬다. 그 전에 새로고침하면 요청이 끊긴다.
    await expect(page.getByText('방에서 나왔어요. 대화는 계속 볼 수 있어요')).toBeVisible();
    await expect(page.getByText('이 방의 알림을 껐어요')).toBeVisible();

    await page.reload();

    await expect(joinButton).toBeVisible();
    await expect(muteButton).toHaveAttribute('aria-pressed', 'true');
  });

  test('없는 방 주소는 빈 상태와 방 둘러보기 버튼을 보인다', async ({ page }) => {
    await page.goto('/rooms/00000000-0000-7000-8000-000000000000');

    await expect(page.getByRole('heading', { level: 1, name: '방을 찾을 수 없어요' })).toBeVisible();
    await page.getByRole('link', { name: '방 둘러보기' }).click();
    await expect(page).toHaveURL('/rooms');
    await expect(page.getByRole('heading', { level: 1, name: '방', exact: true })).toBeVisible();
  });
});

test('참여와 알림 버튼이 하단 탭에 가리지 않는다 (390px)', async ({ context, page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await loginAsMember(context, createUniqueName('김디비'));
  const roomId = await createRoom(context, createUniqueName('PostgreSQL'));
  await page.goto(`/rooms/${roomId}`);
  const joinButton = page.getByRole('button', { name: '참여 중' });
  await expect(joinButton).toBeVisible();

  const tabBarBox = await page.getByRole('navigation', { name: '하단 메뉴' }).boundingBox();
  const joinButtonBox = await joinButton.boundingBox();
  expect(joinButtonBox!.y + joinButtonBox!.height).toBeLessThanOrEqual(tabBarBox!.y);
  expect(joinButtonBox!.height).toBeGreaterThanOrEqual(44);
});

for (const viewport of [
  { name: '데스크톱 1440px', width: 1440, height: 900 },
  { name: '태블릿 768px', width: 768, height: 1024 },
  { name: '모바일 390px', width: 390, height: 844 },
]) {
  test.describe(`방 선택 화면과 방 상세 화면 ${viewport.name}`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    test('방을 고르면 상세로 들어가고, 방 목록으로 링크와 브라우저 뒤로 가기로 선택 화면에 돌아온다', async ({
      context,
      page,
    }) => {
      await loginAsMember(context, createUniqueName('김디비'));
      const firstRoomName = createUniqueName('Kotlin');
      const firstRoomId = await createRoom(context, firstRoomName);
      const secondRoomName = createUniqueName('MCP');
      await createRoom(context, secondRoomName);
      await page.goto('/rooms');
      await waitForAppReady(page);

      await openRoomFromList(page, firstRoomName);
      await expect(page).toHaveURL(`/rooms/${firstRoomId}`);
      await expect(page.getByRole('navigation', { name: '모든 방' })).toHaveCount(0);

      await page.goBack();
      await expect(page).toHaveURL('/rooms');
      await openRoomFromList(page, secondRoomName);

      await page.getByRole('link', { name: '방 목록으로' }).click();
      await expect(page).toHaveURL('/rooms');
      await expect(searchBox(page)).toBeVisible();
    });
  });
}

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
