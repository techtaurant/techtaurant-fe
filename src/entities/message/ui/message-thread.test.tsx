import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { setUpBlockableServer } from '@/entities/message/testing/blockable-conversation';
import { createMessage } from '@/entities/message/testing/create-message';
import { MessageThread } from '@/entities/message/ui/message-thread';
import type { MessageResponse, MessageThreadResponse } from '@/shared/api/generated';
import { ReactQueryProvider } from '@/shared/api/react-query-provider';
import { Toaster } from '@/shared/ui/toast';

const root = createMessage();
const reply = (id: string, parent = root, replyCount = 0) =>
  createMessage({
    id,
    kind: 'REPLY',
    content: id,
    rootMessageId: root.id,
    parentMessageId: parent.id,
    replyCount,
    parentAuthor: parent === root ? null : parent.author,
    author: { id: 'user-' + id, name: id + '님', handle: id },
  });
const first = reply('first', root, 4);
const second = reply('second');
const third = reply('third');
const child = reply('child', first, 2);
const deep = reply('deep', child, 1);
const deeper = reply('deeper', deep);
const last = reply('last', first);
const children = [child, deep, deeper, last];
const all = [first, ...children, second, third];
const thread = (replies = [first, child, deep, second], directReplyCount = 3): MessageThreadResponse => ({
  message: { ...root, replyCount: directReplyCount + replies[0].replyCount },
  replies,
  directReplyCount,
});
const more = (n: number) => screen.getByRole('button', { name: `답글 ${n}개 더 보기` });
const fold = () => screen.getAllByRole('button', { name: '답글 접기' })[0];
const rows = () => screen.getAllByTestId('message-reply');
const ids = () => rows().map((row) => row.dataset.replyId);
const readChildren = 'GET /open-api/messages/first/replies?size=100&cursor=';

const response = (data: unknown, status = 200) =>
  ({
    ok: status === 200,
    status,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ status, message: '', data }),
  }) as Response;
const page = (content: MessageResponse[], nextCursor: string | null = null) =>
  response({ content, nextCursor, size: content.length, hasNext: !!nextCursor });

setUpBlockableServer();
function openThread(initial = thread(), onExpandedChange = jest.fn()) {
  const requests: string[] = [];
  const views: string[] = [];
  const read = jest.fn(async (id: string) => page(id === first.id ? children : all));
  const record = jest.fn(async () => response({}));
  const fallback = global.fetch;
  global.fetch = async (input, init) => {
    const { pathname, searchParams } = new URL(String(input));
    if (pathname.endsWith('/view-logs')) {
      views.push(`${init?.method} ${pathname}`);
      return record();
    }
    if (!pathname.endsWith('/replies')) return fallback(input, init);
    const id = pathname.split('/').at(-2)!;
    requests.push(
      `${init?.method} ${pathname}?size=${searchParams.get('size')}&cursor=${searchParams.get('cursor') ?? ''}`,
    );
    return read(id);
  };
  const view = (value: MessageThreadResponse | null) => (
    <ReactQueryProvider>
      {value && <MessageThread thread={value} onExpandedChange={onExpandedChange} />}
      <Toaster />
    </ReactQueryProvider>
  );
  const { rerender } = render(view(initial));
  return { requests, views, read, record, change: (value: MessageThreadResponse | null) => rerender(view(value)) };
}

it('답글을 1단, 2단, 1단 순으로 놓고 맨 위와 첫 답글 아바타 아래에만 선을 긋는다', () => {
  // Given
  const replies = [{ ...first, replyCount: 1 }, { ...child, replyCount: 0 }, second];
  // When
  openThread(thread(replies, 2));
  // Then
  const article = screen.getByRole('article');
  expect(ids()).toEqual(['first', 'child', 'second']);
  expect(rows().map((row) => row.dataset.replyDepth)).toEqual(['1', '2', '1']);
  expect(
    within(article)
      .getAllByTestId('message-thread-line')
      .map((line) => line.closest<HTMLElement>('[data-reply-id]')?.dataset.replyId),
  ).toEqual([undefined, 'first']);
  expect(screen.queryByRole('button', { name: /더 보기/ })).toBeNull();
});

it('3단과 4단은 2단 자리에 놓고 본문 앞에 바로 위 작성자의 프로필 링크를 붙인다', () => {
  // Given
  openThread(thread(all));
  // When
  fireEvent.click(more(2));
  // Then
  expect(ids()).toEqual(['first', 'child', 'deep', 'deeper', 'last', 'second']);
  expect(within(rows()[1]).queryByRole('link', { name: /^@/ })).toBeNull();
  [child, deep].forEach(({ author }, i) => {
    const row = rows()[i + 2];
    expect(row.dataset.replyDepth).toBe('2');
    expect(within(row).getByRole('link', { name: '@' + author.handle })).toHaveAttribute('href', '/users/' + author.id);
    expect(row).toHaveTextContent(`@${author.handle} ${row.dataset.replyId}`);
  });
});

it('첫 답글 아래만 펼쳤다 접어도 키보드 포커스와 다른 목록의 더 보기 수가 유지된다', async () => {
  // Given
  const user = userEvent.setup();
  const { requests } = openThread();
  expect(screen.getAllByRole('button', { name: /더 보기/ }).map((button) => button.textContent)).toEqual([
    '답글 2개 더 보기',
    '답글 1개 더 보기',
  ]);
  const button = more(2);
  button.focus();
  // When
  await user.keyboard('{Enter}');
  // Then
  await waitFor(() => expect(button).toHaveAttribute('aria-expanded', 'true'));
  expect(fold()).toBe(button);
  expect(button).toHaveFocus();
  expect(ids()).toEqual(['first', 'child', 'deep', 'deeper', 'last', 'second']);
  expect(requests).toEqual([readChildren]);
  await user.keyboard(' ');
  await waitFor(() => expect(ids()).toEqual(['first', 'child', 'deep', 'second']));
  expect(more(2)).toHaveFocus();
  expect(more(1)).toBeVisible();
});

it('답글이 늘거나 줄면 접힌 수를 바꾸고 펼친 목록은 새 답글까지 보여 준다', async () => {
  // Given
  const { change } = openThread();
  fireEvent.click(more(2));
  await screen.findByText('last');
  // When
  const updated = [{ ...first, replyCount: 5 }, ...children, reply('added', first), second];
  change(thread(updated, 3));
  expect(more(1)).toBeVisible();
  change(thread(updated, 4));
  // Then
  expect(more(2)).toBeVisible();
  expect(screen.getByText('added')).toBeVisible();
  expect(fold()).toHaveAttribute('aria-expanded', 'true');
  change(thread(updated, 3));
  expect(more(1)).toBeVisible();
  change(thread(all));
  expect(screen.queryByText('added')).toBeNull();
  expect(screen.getByText('last')).toBeVisible();
});
