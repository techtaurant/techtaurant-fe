import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { refreshCachedMessages } from '@/entities/message/lib/refresh-cached-messages';
import {
  BLOCK_TARGET,
  BLOCK_TARGET_TRACES,
  flushQueryUpdates,
  MASKED_REPLY_TEXT,
  setUpBlockableServer,
} from '@/entities/message/testing/blockable-conversation';
import { createMessage } from '@/entities/message/testing/create-message';
import { MessageThread } from '@/entities/message/ui/message-thread';
import type { MessageResponse, MessageThreadResponse } from '@/shared/api/generated';
import { getQueryClient, ReactQueryProvider } from '@/shared/api/react-query-provider';
import { toast, Toaster } from '@/shared/ui/toast';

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
    author: { id: 'user-' + id, name: id + '님', handle: id, isAgent: false },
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
const readAll = `GET /open-api/messages/${root.id}/replies?size=100&cursor=`;
const loadError = '답글을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.';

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

const hundred = Array.from({ length: 100 }, (_, i) => reply('r' + i));
const longThread = thread(hundred.slice(0, 2), 101);
it('더 보기를 연달아 눌러도 100개씩 한 번만 읽고 마지막 쪽까지 받은 뒤 101개를 순서대로 펼친다', async () => {
  // Given
  const { requests, read } = openThread(longThread);
  const pending = Promise.withResolvers<Response>();
  read.mockResolvedValueOnce(page(hundred, 'next')).mockReturnValueOnce(pending.promise);
  // When
  fireEvent.click(more(99));
  await waitFor(() => expect(requests).toHaveLength(2));
  fireEvent.click(more(99));
  // Then
  expect(ids()).toEqual(['r0', 'r1']);
  await act(async () => pending.resolve(page([third])));
  await waitFor(() => expect(ids()).toEqual([...hundred, third].map((r) => r.id)));
  expect(requests).toEqual([readAll, readAll + 'next']);
});

it.each([1, 2])('%i쪽에서 실패하면 앞의 둘만 남고 안내 뒤 다시 누르면 끝까지 읽는다', async (failedPage) => {
  // Given
  const { read, requests } = openThread(longThread);
  const failure = Promise.withResolvers<Response>();
  if (failedPage === 2) read.mockResolvedValueOnce(page(hundred, 'next'));
  read.mockReturnValueOnce(failure.promise);
  // When
  fireEvent.click(more(99));
  await waitFor(() => expect(requests).toHaveLength(failedPage));
  fireEvent.click(more(99));
  await act(async () => failure.resolve(response(null, 500)));
  // Then
  expect(await screen.findByText(loadError)).toBeVisible();
  expect(more(99)).toHaveAttribute('aria-expanded', 'false');
  expect(ids()).toEqual(['r0', 'r1']);
  const pages = [readAll, readAll + 'next'];
  expect(requests).toEqual(pages.slice(0, failedPage));

  const retry = Promise.withResolvers<void>();
  read.mockImplementation(async () => {
    const isNext = requests.at(-1) === readAll + 'next';
    await retry.promise;
    return isNext ? page([third]) : page(hundred, 'next');
  });
  fireEvent.click(more(99));
  await waitFor(() => expect(requests).toHaveLength(failedPage + 1));
  fireEvent.click(more(99));
  expect(ids()).toEqual(['r0', 'r1']);
  await act(async () => retry.resolve());
  await waitFor(() => expect(ids()).toEqual([...hundred, third].map((r) => r.id)));
  expect(requests.at(-1)).toBe(readAll + 'next');
  // 둘째 쪽 실패 후에는 첫 쪽부터 다시 읽거나 실패한 커서부터 이어 갈 수 있다.
  expect([pages, pages.slice(failedPage - 1)]).toContainEqual(requests.slice(failedPage));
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

it.each([200, 500])('조회 기록이 %i 응답이면 처음 한 번만 기록하고 알림 없이 다시 펼친다', async (status) => {
  // Given
  const { views, record, requests } = openThread(status === 200 ? thread(all) : thread());
  record.mockResolvedValue(response({}, status));
  await flushQueryUpdates();
  expect(views).toEqual([]);
  // When
  fireEvent.click(more(2));
  await screen.findByText('last');
  await waitFor(() => expect(views).toEqual([`POST /open-api/messages/${root.id}/view-logs`]));
  fireEvent.click(fold());
  fireEvent.click(more(2));
  await flushQueryUpdates();
  // Then
  expect(await screen.findByText('last')).toBeVisible();
  expect(views).toHaveLength(1);
  expect(requests).toEqual(status === 200 ? [] : [readChildren]);
  expect(toast.getToasts()).toHaveLength(0);
});

it('전체를 읽은 뒤 안쪽은 더 읽지 않고 처음 펼칠 때와 마지막 접을 때만 알린다', async () => {
  // Given
  const changed = jest.fn();
  const { requests, views } = openThread(thread(), changed);
  // When
  fireEvent.click(more(1));
  await screen.findByText('third');
  expect(screen.queryByText('last')).toBeNull();
  expect(changed.mock.calls).toEqual([[true]]);
  fireEvent.click(more(2));
  await screen.findByText('last');
  fireEvent.click(fold());
  // Then
  expect(changed.mock.calls).toEqual([[true]]);
  fireEvent.click(fold());
  expect(changed.mock.calls).toEqual([[true], [false]]);
  expect(requests).toEqual([readAll]);
  expect(views).toEqual([`POST /open-api/messages/${root.id}/view-logs`]);
});

const openBothLists = async () => {
  const changed = jest.fn();
  const result = openThread(thread(), changed);
  const outer = more(1);
  fireEvent.click(outer);
  await screen.findByText('third');
  const inner = more(2);
  fireEvent.click(inner);
  await screen.findByText('last');
  return { ...result, changed, outer, inner };
};

it('1단을 먼저 접어도 첫 답글 아래는 다시 읽거나 접지 않고 마지막에 접을 때만 닫힘을 알린다', async () => {
  // Given
  const { outer, inner, requests, changed } = await openBothLists();
  // When
  fireEvent.click(outer);
  // Then
  expect(inner).toHaveAttribute('aria-expanded', 'true');
  expect(screen.getByText('last')).toBeVisible();
  await flushQueryUpdates();
  expect(more(1)).toHaveAttribute('aria-expanded', 'false');
  expect(ids()).toEqual(['first', 'child', 'deep', 'deeper', 'last', 'second']);
  expect(requests).toEqual([readAll]);
  expect(changed.mock.calls).toEqual([[true]]);

  fireEvent.click(inner);
  expect(inner).toHaveAttribute('aria-expanded', 'false');
  expect(changed.mock.calls).toEqual([[true], [false]]);
  expect(requests).toEqual([readAll]);
});

it('1단을 접은 뒤 새 묶음의 답글 본문과 수가 바뀌면 펼쳐 둔 2단에 이전 전체 조회가 남지 않는다', async () => {
  // Given
  const { outer, inner, change } = await openBothLists();
  fireEvent.click(outer);
  await flushQueryUpdates();
  const edited = [child, deep, deeper, { ...last, content: '수정한 답글' }];
  // When
  change(thread([first, ...edited, second]));
  // Then
  expect(screen.getByText('수정한 답글')).toBeVisible();
  expect(screen.queryByText('last')).toBeNull();
  change(thread([{ ...first, replyCount: 5 }, ...edited, reply('added', first), second]));
  await flushQueryUpdates();
  expect(inner).toHaveAttribute('aria-expanded', 'true');
  expect(screen.getByText('수정한 답글')).toBeVisible();
  expect(ids()).toEqual(['first', 'child', 'deep', 'deeper', 'last', 'added', 'second']);
});

it('1단을 접고 같은 수의 새 미리보기를 받으면 펼친 2단의 수정과 미리보기 밖 차단까지 반영한다', async () => {
  // Given
  const parent = { ...first, replyCount: 3 };
  const before = reply('before', parent);
  const visible = { ...reply('visible', parent), author: BLOCK_TARGET };
  const extra = { ...reply('extra', parent), author: BLOCK_TARGET };
  let nested = [before, visible, extra];
  const preview = () => thread([parent, ...nested.slice(0, 2), second], 4);
  const changed = jest.fn();
  const { read, change } = openThread(preview(), changed);
  read.mockImplementation(async (id) =>
    page(id === parent.id ? nested : [parent, ...nested, second, third, reply('fourth')]),
  );
  const outer = more(2);
  fireEvent.click(outer);
  await screen.findByText('third');
  const inner = more(1);
  fireEvent.click(inner);
  await screen.findByText('extra');
  fireEvent.click(outer);
  await flushQueryUpdates();
  expect(screen.getByText('extra')).toBeVisible();
  // When
  nested = [
    { ...before, content: '수정한 답글' },
    { ...visible, isBanned: true, content: '' },
    { ...extra, isBanned: true, content: '' },
  ];
  change(preview());
  // Then
  expect(inner).toHaveAttribute('aria-expanded', 'true');
  await waitFor(() => {
    expect(
      rows()
        .slice(1, 4)
        .map((row) => row.textContent),
    ).toEqual(['수정한 답글', MASKED_REPLY_TEXT, MASKED_REPLY_TEXT].map((text) => expect.stringContaining(text)));
  });
  expect(ids()).toEqual(['first', 'before', 'visible', 'extra', 'second']);
  for (const old of [before, visible, extra]) expect(screen.queryByText(old.content)).toBeNull();
  for (const trace of BLOCK_TARGET_TRACES) expect(screen.getByRole('article').innerHTML).not.toContain(trace);
  expect(inner).toHaveAttribute('aria-expanded', 'true');
  expect(changed.mock.calls).toEqual([[true]]);
});

it('미리보기에는 2단이 하나뿐이어도 1단을 펼쳐 세 개를 받으면 새 개수로 더 보고 모두 읽는다', async () => {
  // Given
  const parent = { ...first, replyCount: 1 };
  const original = reply('original', parent);
  const nested = [original, reply('added', parent), last];
  const { read } = openThread(thread([parent, original, second]));
  read.mockImplementation(async (id) =>
    page(id === parent.id ? nested : [{ ...parent, replyCount: 3 }, ...nested, second, third]),
  );
  // When
  fireEvent.click(more(1));
  await screen.findByText('third');
  // Then
  expect(ids()).toEqual(['first', 'original', 'added', 'second', 'third']);
  const inner = more(1);
  expect(inner).toHaveAttribute('aria-expanded', 'false');
  fireEvent.click(inner);
  expect(await screen.findByText('last')).toBeVisible();
  expect(ids()).toEqual(['first', 'original', 'added', 'last', 'second', 'third']);
});

it('1단 다시 읽기가 실패해도 세 개에서 네 개로 늘어난 2단을 더 보면 따로 읽어 모두 펼친다', async () => {
  // Given
  const parent = { ...first, replyCount: 3 };
  const { read, requests, change } = openThread(thread([parent, child, deep, second], 4));
  read.mockResolvedValueOnce(page([parent, child, deep, deeper, second, third, reply('fourth')]));
  fireEvent.click(more(2));
  await screen.findByText('fourth');
  expect(more(1)).toHaveAttribute('aria-expanded', 'false');
  read.mockResolvedValueOnce(response(null, 500));
  change(thread([first, child, deep, second], 4));
  await waitFor(() => expect(requests).toEqual([readAll, readAll]));
  await waitFor(() => expect(getQueryClient().isFetching()).toBe(0));
  await flushQueryUpdates();
  expect(screen.getByText('fourth')).toBeVisible();

  // When
  const inner = more(2);
  fireEvent.click(inner);

  // Then
  await waitFor(() => expect(requests).toEqual([readAll, readAll, readChildren]));
  expect(await screen.findByText('last')).toBeVisible();
  expect(inner).toHaveAttribute('aria-expanded', 'true');
  expect(ids()).toEqual(['first', 'child', 'deep', 'deeper', 'last', 'second', 'third', 'fourth']);
});

it.each(['성공', '실패'])(
  '맨 위 메시지를 추천한 직후와 다시 읽기 %s 후에도 1단 다섯 개와 넷째 아래 세 개가 펼쳐져 있다',
  async (result) => {
    // Given
    const one = reply('one');
    const fourth = reply('fourth', root, 3);
    const nested = ['a', 'b', 'c'].map((id) => reply(id, fourth));
    const replies = [one, second, third, fourth, ...nested, reply('fifth')];
    const initial = { ...thread([one, second], 5), message: { ...root, replyCount: replies.length } };
    const changed = jest.fn();
    const { read, change } = openThread(initial, changed);
    const readPage = (id: string) => page(id === fourth.id ? nested : replies);
    read.mockImplementation(async (id) => readPage(id));
    fireEvent.click(more(3));
    await screen.findByText('fifth');
    expect(ids()).toEqual(['one', 'second', 'third', 'fourth', 'a', 'b', 'fifth']);
    fireEvent.click(more(1));
    await screen.findByText('c');
    const shown = () => ({ ids: ids(), expanded: screen.queryAllByRole('button', { expanded: true }).length });
    const opened = { ids: replies.map(({ id }) => id), expanded: 2 };
    expect(shown()).toEqual(opened);

    // When
    const pending = Promise.withResolvers<void>();
    read.mockImplementation(async (id) => {
      await pending.promise;
      return result === '성공' ? readPage(id) : response(null, 500);
    });
    change({ ...initial, message: { ...initial.message, likeStatus: 'LIKE', likeCount: 1 } });
    const immediate = shown();
    await act(async () => pending.resolve());
    await waitFor(() => expect(getQueryClient().isFetching()).toBe(0));
    await flushQueryUpdates();

    // Then
    expect({ immediate, settled: shown(), changes: changed.mock.calls, toasts: toast.getToasts().length }).toEqual({
      immediate: opened,
      settled: opened,
      changes: [[true]],
      toasts: 0,
    });
  },
);

it.each(['다른 묶음을 열면', '화면을 떠나면'])(
  '읽는 도중 %s 늦게 온 답글을 펼치거나 다음 쪽을 요청하지 않는다',
  async (action) => {
    // Given
    const changed = jest.fn();
    const { change, read, requests } = openThread(longThread, changed);
    const pending = Promise.withResolvers<Response>();
    read.mockReturnValueOnce(pending.promise);
    fireEvent.click(more(99));
    await waitFor(() => expect(requests).toHaveLength(1));
    // When
    change(
      action === '다른 묶음을 열면'
        ? { message: createMessage({ id: 'other', content: '다른 대화' }), replies: [], directReplyCount: 0 }
        : null,
    );
    await act(async () => pending.resolve(page(hundred, 'next')));
    await flushQueryUpdates();
    // Then
    expect(requests).toHaveLength(1);
    expect(changed).not.toHaveBeenCalled();
    expect(screen.queryByTestId('message-reply')).toBeNull();
    if (action === '다른 묶음을 열면') expect(screen.getByText('다른 대화')).toBeVisible();
    expect(toast.getToasts()).toHaveLength(0);
  },
);

it('읽는 동안 같은 묶음에 전체 답글이 도착하면 늦은 응답이 새 본문을 덮지 않는다', async () => {
  // Given
  const { read, requests, change } = openThread();
  const pending = Promise.withResolvers<Response>();
  read.mockReturnValueOnce(pending.promise);
  fireEvent.click(more(2));
  await waitFor(() => expect(requests).toEqual([readChildren]));
  // When
  change(thread([first, child, deep, deeper, { ...last, content: '바뀐 답글' }, second, third]));
  await act(async () => pending.resolve(page(children)));
  await flushQueryUpdates();
  // Then
  expect(await screen.findByText('바뀐 답글')).toBeVisible();
  expect(screen.queryByText('last')).toBeNull();
});

it('펼쳐서 읽은 답글도 차단하면 작성자와 본문이 가려지고 자리는 남는다', async () => {
  // Given
  const { read, requests } = openThread();
  read.mockResolvedValueOnce(page([...children.slice(0, 3), { ...last, author: BLOCK_TARGET }]));
  fireEvent.click(more(2));
  await screen.findByText(BLOCK_TARGET.name);
  // When
  read.mockResolvedValue(page([...children.slice(0, 3), { ...last, isBanned: true, content: '' }]));
  await act(() => refreshCachedMessages(getQueryClient(), BLOCK_TARGET.id));
  // Then
  expect(await screen.findByText(MASKED_REPLY_TEXT)).toBeVisible();
  expect(requests).toEqual([readChildren, readChildren]);
  const article = screen.getByRole('article');
  for (const trace of BLOCK_TARGET_TRACES) expect(article.innerHTML).not.toContain(trace);
  expect(screen.queryByText('last')).toBeNull();
});
