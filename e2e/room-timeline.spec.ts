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

  test('맨 아래에서 다음 쪽 읽기가 실패하면 스크롤하지 않아도 안내와 다시 시도가 보인다', async ({ page }) => {
    const context = page.context();
    const name = createUniqueName('이어읽기');
    await loginAsMember(context, createUniqueName('독자'));
    const id = await createRoom(context, name);
    const send = (content: string) => createMessage(context, { roomIds: [id], content });
    await send('먼저 읽은 대화');
    await page.goto(`/rooms/${id}`);
    const viewport = conversation(page, name);
    await expect(viewport.getByText('먼저 읽은 대화')).toBeInViewport();

    // 창 복귀로 첫 20개를 받은 뒤, 그다음 커서의 요청만 끊는다.
    let firstCursor: string | undefined;
    await page.route(
      (url) => url.pathname === `/open-api/rooms/${id}/messages`,
      (route) => {
        const request = route.request();
        const cursor = new URL(request.url()).searchParams.get('cursor');
        if (request.method() !== 'GET' || !cursor) return route.continue();
        firstCursor ??= cursor;
        return cursor === firstCursor ? route.continue() : route.abort();
      },
    );
    for (let i = 1; i <= 21; i++) await send(`새 대화 ${i}번째 줄입니다.`);
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange', { bubbles: true })));

    await expect(viewport.getByText('새 대화 20번째 줄입니다.')).toBeAttached();
    const notice = viewport.getByText('다음 대화를 불러오지 못했어요.');
    await expect(notice).toBeVisible();
    await expect(notice).toBeInViewport({ ratio: 1 });
    await expect(viewport.getByRole('button', { name: '다시 시도' })).toBeInViewport({ ratio: 1 });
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
