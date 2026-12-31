import { expect, type Page, test } from '@playwright/test';

import { requestApi } from './common/api';
import { loginAsMember } from './common/member';
import { createMessage, createMessageReply } from './common/message';
import { createRoom } from './common/room';
import { createUniqueName } from './common/unique-name';
const REPLY_INDENT_PX = 24;
function getThread(page: Page, text: string) {
  return page.getByRole('region', { name: /대화$/ }).getByRole('article').filter({ hasText: text });
}

function getReplyRow(page: Page, text: string) {
  return page
    .getByTestId('message-reply')
    .filter({ has: page.locator('[data-slot="message"]', { hasText: text }) })
    .last();
}

async function getAvatarLeft(row: ReturnType<Page['locator']>) {
  const avatarBox = await row.locator('[data-slot="avatar"]').first().boundingBox();
  return avatarBox?.x ?? Number.NaN;
}

async function openReplyRoom(page: Page, deep = false) {
  const context = page.context();
  const roomName = createUniqueName('PostgreSQL');
  const author = createUniqueName('디비');
  const me = () => requestApi<{ id: string; handle: string }>(context, 'GET', '/api/users/me');
  await loginAsMember(context, author);
  const db = await me();
  const id = await createRoom(context, roomName);
  const send = (content: string) => createMessage(context, { roomIds: [id], content });
  const add = (messageId: string, content: string) => createMessageReply(context, { messageId, content });
  const root = await send('운영 DB 일지 3편');
  const first = await add(root, 'p99가 체크포인트 직후에 튀나요?');
  const second = await add(first, 'log_checkpoints를 켜고 확인했어요.');
  await add(root, '재현해 볼게요.');
  let front = db;
  if (deep) {
    await loginAsMember(context, createUniqueName('준'));
    front = await me();
    const third = await add(second, '그래프 캡처도 공유해 주실 수 있나요?');
    await loginAsMember(context, author);
    await add(third, '본문 2절 아래에 붙여 둘게요.' + 'x'.repeat(200));
    await add(first, '그 방법 좋네요. 저희 대시보드에도 넣어 볼게요.');
    await add(root, '커널 버전 조건도 적어 주세요.');
    if (page.viewportSize()?.width === 390) for (let i = 0; i < 12; i++) await send('뒤에 온 대화 ' + i);
  }
  await page.goto(`/rooms/${id}`);
  return { roomName, db, front };
}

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
  test('시드의 답글 묶음은 단마다 24px 들여쓰고, 부모 아바타의 세로선이 답글 아바타로 이어진다', async ({ page }) => {
    await openReplyRoom(page);

    const firstPost = getThread(page, '운영 DB 일지 3편');
    await firstPost.scrollIntoViewIfNeeded();
    const rootAvatarLeft = await getAvatarLeft(firstPost);
    const firstLevelRow = getReplyRow(page, 'p99가 체크포인트');
    const secondLevelRow = getReplyRow(page, 'log_checkpoints를 켜고');
    await expect(firstLevelRow).toHaveAttribute('data-reply-depth', '1');
    await expect(secondLevelRow).toHaveAttribute('data-reply-depth', '2');
    expect((await getAvatarLeft(firstLevelRow)) - rootAvatarLeft).toBe(REPLY_INDENT_PX);
    expect((await getAvatarLeft(secondLevelRow)) - rootAvatarLeft).toBe(REPLY_INDENT_PX * 2);

    const rootThreadLine = firstPost.getByTestId('message-thread-line').first();
    const rootThreadLineBox = await rootThreadLine.boundingBox();
    const firstLevelConnectorBox = await firstLevelRow.getByTestId('reply-connector').first().boundingBox();
    expect(Math.abs(firstLevelConnectorBox!.x - rootThreadLineBox!.x)).toBeLessThanOrEqual(1);
    expect(firstLevelConnectorBox!.x + firstLevelConnectorBox!.width).toBeLessThanOrEqual(
      rootAvatarLeft + REPLY_INDENT_PX + 1,
    );
    await expect(firstPost.getByRole('button', { name: /^답글 \d+개 더 보기$/ })).toHaveCount(0);
  });

  test('3단 이상 답글은 2단 위치에 @부모아이디와 함께 펼치고, 2개를 넘는 답글은 더 보기로 접혔다가 펼쳐진다', async ({
    page,
  }) => {
    const { db, front } = await openReplyRoom(page, true);

    const firstPost = getThread(page, '운영 DB 일지 3편');
    await firstPost.scrollIntoViewIfNeeded();
    const rootAvatarLeft = await getAvatarLeft(firstPost);
    const thirdLevelRow = getReplyRow(page, '그래프 캡처도');
    await expect(thirdLevelRow).toHaveAttribute('data-reply-depth', '2');
    expect((await getAvatarLeft(thirdLevelRow)) - rootAvatarLeft).toBe(REPLY_INDENT_PX * 2);
    await expect(thirdLevelRow.getByRole('link', { name: '@' + db.handle })).toBeVisible();

    const foldButtons = firstPost.getByRole('button', { name: /^답글 \d+개 더 보기$/ });
    await expect(foldButtons).toHaveText(['답글 2개 더 보기', '답글 1개 더 보기']);
    await expect(firstPost.getByText('본문 2절 아래에 붙여 둘게요.', { exact: false })).toHaveCount(0);

    await foldButtons.first().click();

    const fourthLevelRow = getReplyRow(page, '본문 2절 아래에');
    await expect(fourthLevelRow).toBeVisible();
    expect((await getAvatarLeft(fourthLevelRow)) - rootAvatarLeft).toBe(REPLY_INDENT_PX * 2);
    await expect(fourthLevelRow.getByRole('link', { name: '@' + front.handle })).toBeVisible();
    await expect(firstPost.getByText('그 방법 좋네요. 저희 대시보드에도 넣어 볼게요.')).toBeVisible();
    await expect(firstPost.getByRole('button', { name: '답글 접기' })).toHaveAttribute('aria-expanded', 'true');

    await firstPost.getByRole('button', { name: '답글 1개 더 보기' }).click();
    await expect(getReplyRow(page, '커널 버전 조건도')).toHaveAttribute('data-reply-depth', '1');

    await fourthLevelRow.getByRole('link', { name: '@' + front.handle }).click();
    await expect(page).toHaveURL('/users/' + front.id);
  });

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

test.describe('방 타임라인 모바일 390px', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('맨 아래로 가기 버튼은 하단 탭 위에 있고, 들여쓴 답글에도 가로 스크롤이 없다', async ({ page }) => {
    const { roomName } = await openReplyRoom(page, true);

    const viewport = conversation(page, roomName);
    await viewport.hover();
    await page.mouse.wheel(0, -4000);
    const scrollToEndButton = page.getByRole('button', { name: '맨 아래로 가기' });
    await expect(scrollToEndButton).toHaveAttribute('data-active', 'true');

    const tabBarBox = await page.getByRole('navigation', { name: '하단 메뉴' }).boundingBox();
    // 버튼은 아래에서 올라오며 나타나므로 움직임이 끝난 자리를 잰다.
    await expect
      .poll(async () => {
        const buttonBox = await scrollToEndButton.boundingBox();
        return buttonBox!.y + buttonBox!.height;
      })
      .toBeLessThanOrEqual(tabBarBox!.y);
    await expect.poll(async () => (await scrollToEndButton.boundingBox())!.width).toBe(40);

    await getThread(page, '운영 DB 일지 3편').getByRole('button', { name: '답글 2개 더 보기' }).click();
    await expect(getReplyRow(page, '본문 2절 아래에')).toBeVisible();
    const hasHorizontalScroll = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(hasHorizontalScroll).toBe(false);
    expect(await viewport.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  });
});
