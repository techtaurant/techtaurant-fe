import { expect, type Page, test } from '@playwright/test';

import { loginAsMember } from './common/member';
import { createMessage } from './common/message';
import { createRoom } from './common/room';
import { createUniqueName } from './common/unique-name';
function conversation(page: Page, roomName: string) {
  return page.getByRole('region', { name: `#${roomName} 대화` });
}
async function openRoom(page: Page) {
  const roomName = createUniqueName('PostgreSQL');
  const context = page.context();
  await loginAsMember(context, createUniqueName('독자'));
  const id = await createRoom(context, roomName);
  for (let i = 1; i <= 15; i++) await createMessage(context, { roomIds: [id], content: `대화 ${i}번째 줄입니다.` });
  await page.goto(`/rooms/${id}`);
  return roomName;
}
test.describe('방 타임라인 데스크톱 1440px', () => {
  test.use({ viewport: { width: 1440, height: 900 } });
  test('처음에는 맨 아래에서 시작하고, 위로 올라가면 맨 아래로 가기 버튼이 나타나 누르면 맨 아래로 돌아간다', async ({
    page,
  }) => {
    const roomName = await openRoom(page);

    const viewport = conversation(page, roomName);
    const scrollToEndButton = page.getByRole('button', { name: '맨 아래로 가기' });
    const distanceFromEnd = () =>
      viewport.evaluate((element) => element.scrollHeight - element.scrollTop - element.clientHeight);
    await expect.poll(distanceFromEnd).toBeLessThanOrEqual(1);
    await expect(scrollToEndButton).toHaveAttribute('data-active', 'false');
    // 페이지 전체는 스크롤하지 않고 대화 열만 스크롤한다.
    expect(await page.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight)).toBe(true);

    await viewport.hover();
    await page.mouse.wheel(0, -1200);

    await expect(scrollToEndButton).toHaveAttribute('data-active', 'true');
    await expect(scrollToEndButton).toHaveCSS('opacity', '1');
    await scrollToEndButton.click();
    await expect.poll(distanceFromEnd).toBeLessThanOrEqual(1);
    await expect(scrollToEndButton).toHaveAttribute('data-active', 'false');
  });
});

test.describe('방 타임라인 로딩 1440px', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('첫 스크롤 위치를 잡기 전(하이드레이션 전)에는 대화 대신 메시지 행 모양 Skeleton을 보이고, 잡은 뒤에는 숨긴다', async ({
    page,
  }) => {
    // 앱 스크립트를 막으면 서버가 그린 대화는 MessageScroller가 맨 아래로 옮기기 전 상태(숨김)로 남는다.
    await page.route(/\/_next\/static\/chunks\/.*\.js$/, (route) => route.abort());
    const roomName = await openRoom(page);

    await expect(page.getByTestId('pending-conversation-skeleton')).toBeVisible();
    await expect(page.getByText('대화 15번째 줄입니다.')).toBeAttached();
    // 숨은 요소는 접근성 트리에서 빠지므로 역할 대신 data-slot으로 찾는다.
    await expect(page.locator('[data-slot="message-scroller-viewport"]')).toHaveCSS('visibility', 'hidden');

    await page.unrouteAll();
    await page.reload();

    await expect(conversation(page, roomName)).toHaveCSS('visibility', 'visible');
    await expect(page.getByTestId('pending-conversation-skeleton')).toBeHidden();
  });
});
