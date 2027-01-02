import { expect, type Page, test } from '@playwright/test';

import { requestApi } from './common/api';
import { loginAsMember } from './common/member';
import { createMessage, createMessageReply } from './common/message';
import { createRoom } from './common/room';
import { createUniqueName } from './common/unique-name';
const viewports = [
  { name: '데스크톱 1440px', width: 1440, height: 900 },
  { name: '모바일 390px', width: 390, height: 844 },
];

function getThread(page: Page, text: string) {
  return page.getByRole('region', { name: /대화$/ }).getByRole('article').filter({ hasText: text });
}

async function openCard(page: Page, content: string, mention = false) {
  const context = page.context();
  await loginAsMember(context, createUniqueName('독자'));
  const me = await requestApi<{ id: string; handle: string }>(context, 'GET', '/api/users/me');
  const roomId = await createRoom(context, createUniqueName('데이터'));
  const messageId = await createMessage(context, { roomIds: [roomId], content });
  await createMessageReply(context, { messageId, content: mention ? `@${me.handle} 감사합니다.` : '같이 해 봐요.' });
  await page.goto(`/rooms/${roomId}`);
  return me;
}

for (const viewport of viewports) {
  test.describe(`방 타임라인 메시지 카드 (${viewport.name})`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    test('카드에는 테두리가 없고 행 아래 구분선 하나만 있으며, hover하면 행 배경이 밝아진다', async ({ page }) => {
      const context = page.context();
      await loginAsMember(context, createUniqueName('독자'));
      const id = await createRoom(context, createUniqueName('통계'));
      await createMessage(context, { roomIds: [id], content: 'pg_stat_io로 백엔드별 통계를 봤어요.' });
      await page.goto(`/rooms/${id}`);

      const thread = getThread(page, 'pg_stat_io로 백엔드별');
      await expect(thread).toHaveCSS('border-top-width', '0px');
      await expect(thread).toHaveCSS('border-left-width', '0px');
      await expect(thread).toHaveCSS('border-bottom-width', '1px');

      const restingBackground = await thread.evaluate((element) => getComputedStyle(element).backgroundColor);
      await thread.getByText('pg_stat_io로 백엔드별', { exact: false }).hover();
      await expect
        .poll(() => thread.evaluate((element) => getComputedStyle(element).backgroundColor))
        .not.toBe(restingBackground);
    });

    test('답글로 이어지는 아바타 아래에 세로 연결선이 보이고, 답글 아바타로 꺾여 들어간다', async ({ page }) => {
      await openCard(page, '이 문장 하나로 팀 설득 끝.\n더 자세히 읽어 보세요.');

      const lineComment = getThread(page, '이 문장 하나로 팀 설득 끝');
      await lineComment.scrollIntoViewIfNeeded();
      const threadLines = lineComment.getByTestId('message-thread-line');
      await expect(threadLines).toHaveCount(1);
      const threadLineBox = await threadLines.first().boundingBox();
      expect(threadLineBox?.width).toBe(2);
      expect(threadLineBox?.height ?? 0).toBeGreaterThan(20);
      const connectorBox = await lineComment.getByTestId('reply-connector').boundingBox();
      // 꺾인 선은 부모 세로선이 끝나는 곳에서 이어진다.
      expect(Math.abs((connectorBox?.y ?? 0) - (threadLineBox!.y + threadLineBox!.height))).toBeLessThanOrEqual(2);
      expect(Math.abs((connectorBox?.x ?? 0) - threadLineBox!.x)).toBeLessThanOrEqual(1);
    });

    test('답글의 @멘션을 누르면 그 사람의 프로필로 간다', async ({ page }) => {
      const me = await openCard(page, 'MCP로 블로그 초안을 작성했어요.', true);

      await getThread(page, 'MCP로 블로그 초안을')
        .getByRole('link', { name: '@' + me.handle })
        .click();

      await expect(page).toHaveURL('/users/' + me.id);
    });

    test('대화 중간에서 답글을 펼치고 접어도 누른 버튼이 같은 자리에 남는다', async ({ page }) => {
      // Given
      const context = page.context();
      await loginAsMember(context, createUniqueName('독자'));
      const id = await createRoom(context, createUniqueName('읽던자리'));
      const send = (content: string) => createMessage(context, { roomIds: [id], content });
      for (let i = 0; i < 12; i++) await send('이전 대화 ' + i);
      const messageId = await send('이 자리에서 읽어요');
      for (let i = 0; i < 5; i++) await createMessageReply(context, { messageId, content: '답글 번호 ' + i });
      for (let i = 0; i < 3; i++) await send('다음 대화 ' + i);
      await page.goto(`/rooms/${id}`);
      const thread = getThread(page, '이 자리에서 읽어요');
      const button = thread.getByRole('button', { name: /^답글 (3개 더 보기|접기)$/ });
      await page.getByRole('region', { name: /대화$/ }).hover();
      await page.mouse.wheel(0, -160);
      await expect(page.getByRole('button', { name: '맨 아래로 가기' })).toHaveAttribute('data-active', 'true');
      await expect(button).toBeInViewport({ ratio: 1 });
      const top = async () =>
        button.evaluate(async (el) => {
          await new Promise(requestAnimationFrame);
          await new Promise(requestAnimationFrame);
          return el.getBoundingClientRect().top;
        });
      const initial = await top();
      // When
      await button.click();
      await expect(thread.getByText('답글 번호 4')).toBeVisible();
      // Then
      await expect(button).toHaveText('답글 접기');
      expect(Math.abs((await top()) - initial)).toBeLessThanOrEqual(2);
      await button.click();
      await expect(thread.getByText('답글 번호 4')).toBeHidden();
      await expect(button).toHaveText('답글 3개 더 보기');
      expect(Math.abs((await top()) - initial)).toBeLessThanOrEqual(2);
    });
  });
}
