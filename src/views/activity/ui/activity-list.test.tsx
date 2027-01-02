import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import {
  getMyUnreadNotificationCountQueryKey,
  getNotificationListQueryKey,
  useGetMyUnreadNotificationCount,
} from '@/entities/notification';
import { createNotification } from '@/entities/notification/testing/create-notification';
import { getMeQueryKey, getUserFollowingsQueryKey } from '@/entities/user';
import { LoginRequired } from '@/features/auth';
import { RealtimeConnection } from '@/features/realtime';
import { useUserBlock, useUserUnblock } from '@/features/user-block';
import { ApiError } from '@/shared/api/api-error';
import { customFetch } from '@/shared/api/custom-fetch';
import { FakeEventSource } from '@/shared/api/fake-event-source';
import type { MarkAllNotificationsReadResponse } from '@/shared/api/generated';
import { getQueryClient, ReactQueryProvider } from '@/shared/api/react-query-provider';
import { stubIntersectionObserver } from '@/shared/lib/stub-intersection-observer';
import { toast } from '@/shared/ui/toast';
import { ActivityView } from '@/views/activity/ui/activity-view';

jest.mock('@/shared/api/custom-fetch', () => ({ customFetch: jest.fn() }));

let mockTab = '';
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
  usePathname: () => '/activity',
  useSearchParams: () => new URLSearchParams(mockTab ? { tab: mockTab } : {}),
}));

const client = getQueryClient();
const originalEventSource = globalThis.EventSource;
const request = jest.mocked(customFetch);
const load = jest.fn<Promise<unknown>, [cursor: string | null, size: string | null]>();
const loadCount = jest.fn<Promise<number>, []>();
const markAll = jest.fn<Promise<MarkAllNotificationsReadResponse>, []>();
const readAt = '2026-12-25T01:52:00.123456Z';
const earlier = '2026-12-25T01:52:00Z';
const rows = Array.from({ length: 25 }, (_, index) =>
  createNotification({ id: String(index), type: 'FOLLOWER_POST', actionText: `새 글 ${index + 1}` }),
);
const page = (content: typeof rows, nextCursor: string | null = null) => ({
  data: { content, nextCursor, hasNext: nextCursor !== null, size: content.length },
});
const first = page(rows.slice(0, 20), 'older+20');
const last = page(rows.slice(20));
const empty = '아직 알림이 없어요';
const failure = '알림을 불러오지 못했어요.';
const retry = { name: '다시 시도' };
const loading = { name: '알림을 불러오는 중' };

function openActivity() {
  const { enterViewport } = stubIntersectionObserver();
  render(
    <LoginRequired>
      <ActivityView />
    </LoginRequired>,
    { wrapper: ReactQueryProvider },
  );
  return () => act(() => enterViewport());
}

beforeEach(() => {
  mockTab = '';
  client.setQueryData(getMeQueryKey(), { data: { id: 'me' } });
  load.mockReset();
  loadCount.mockReset().mockImplementation(async () => (markAll.mock.calls.length ? 0 : 25));
  markAll.mockReset().mockResolvedValue({ readAt });
  request.mockReset().mockImplementation(async (url) => {
    const { pathname, searchParams } = new URL(url);
    if (pathname === '/api/notifications/unread-count') return { data: { unreadCount: await loadCount() } };
    if (pathname === '/api/notifications/read-all') return { data: await markAll() };
    if (pathname === '/api/users/author/ban') return {};
    if (pathname === '/api/users/me') return { data: { id: 'me' } };
    if (pathname === '/api/notifications') return load(searchParams.get('cursor'), searchParams.get('size'));
    throw new Error(pathname);
  });
});

afterEach(() => {
  globalThis.EventSource = originalEventSource;
  toast.dismiss();
  jest.restoreAllMocks();
  jest.useRealTimers();
  client.clear();
});

const expectAllRows = () =>
  expect(screen.getAllByText(/^새 글 /).map((node) => node.textContent)).toEqual(rows.map((row) => row.actionText));

const reply = createNotification({
  id: 'reply',
  type: 'POST_COMMENT',
  category: 'REPLY',
  actionText: '내 글에 댓글을 남겼어요',
});
const mentionEmpty = '멘션 알림이 아직 없어요';

function openTab(tab: string) {
  stubIntersectionObserver();
  mockTab = tab;
  const { rerender } = render(<ActivityView />, { wrapper: ReactQueryProvider });
  return (nextTab: string) => {
    mockTab = nextTab;
    rerender(<ActivityView />);
  };
}

const requestedCategories = () =>
  request.mock.calls
    .map(([url]) => new URL(url))
    .filter(({ pathname }) => pathname === '/api/notifications')
    .map(({ searchParams }) => searchParams.get('category'));

const listKey = getNotificationListQueryKey({ size: 20, viewerId: 'me' });
const expectUnreadCount = (unreadCount: number) =>
  expect(client.getQueryData(getMyUnreadNotificationCountQueryKey())).toMatchObject({ data: { unreadCount } });
const dotId = 'activity-unread-dot';
const dots = () => screen.queryAllByTestId(dotId);
const asRead = (row: typeof reply, at = readAt) => ({ ...row, isRead: true, readAt: at });
const cachedPage = (content: typeof rows) => ({ pages: [page(content)], pageParams: [undefined] });
const cachedReadTimes = (key: typeof listKey) =>
  client.getQueryData<ReturnType<typeof cachedPage>>(key)?.pages[0].data.content.map((row) => row.readAt);

async function openAndRead(row = reply) {
  const reachEnd = openActivity();
  expect(await screen.findByText(row.actionText)).toBeVisible();
  await waitFor(() => expect(client.isMutating()).toBe(0));
  return reachEnd;
}

it('활동을 열면 한 번에 읽고, 안 읽은 수가 0이 되어도 새 알림 두 개에만 점이 남는다', async () => {
  const pending = Promise.withResolvers<MarkAllNotificationsReadResponse>();
  markAll.mockReturnValueOnce(pending.promise);
  const recount = Promise.withResolvers<number>();
  loadCount.mockResolvedValueOnce(2).mockReturnValue(recount.promise);
  const old = asRead(rows[2], earlier);
  const replyKey = getNotificationListQueryKey({ size: 20, viewerId: 'me', category: 'REPLY' });
  client.setQueryData(replyKey, cachedPage([reply]));
  load.mockResolvedValue(page([rows[0], reply, old]));

  openActivity();
  await screen.findByText(old.actionText);
  expect(dots()).toHaveLength(2);
  await waitFor(() => expect(markAll).toHaveBeenCalledTimes(1));
  const options = request.mock.calls.find(([url]) => url.endsWith('/notifications/read-all'))?.[1];
  expect(options?.method).toBe('PATCH');
  expect(options?.body).toBeUndefined();

  pending.resolve({ readAt });
  await waitFor(() => expect(loadCount).toHaveBeenCalledTimes(2));
  expectUnreadCount(0);
  expect(cachedReadTimes(listKey)).toEqual([readAt, readAt, earlier]);
  expect(cachedReadTimes(replyKey)).toEqual([readAt]);
  recount.resolve(0);
  await waitFor(() => expect(client.isMutating()).toBe(0));
  expect(dots()).toHaveLength(2);
  expect(screen.getByRole('link', { name: /새 글 3/ })).not.toHaveAccessibleName(/새 알림/);
  expect(markAll).toHaveBeenCalledTimes(1);
});

it('이어서 받은 스무 개 중 이번에 읽은 알림에만 점이 있고 같은 초에 먼저 읽은 알림에는 없다', async () => {
  const next = first.data.content.map((row, index) =>
    asRead({ ...row, id: `next-${row.id}`, actionText: `다음 ${row.actionText}` }, index === 0 ? readAt : earlier),
  );
  load.mockResolvedValueOnce(first).mockResolvedValueOnce(page(next));
  const reachEnd = await openAndRead(rows[19]);

  reachEnd();
  await screen.findByText(next[19].actionText);

  const appended = screen.getAllByRole('listitem').slice(20);
  expect(appended).toHaveLength(20);
  expect(within(appended[0]).getByTestId(dotId)).toBeVisible();
  for (const item of appended.slice(1)) expect(within(item).queryByTestId(dotId)).toBeNull();
  expect(dots()).toHaveLength(21);
  expect(markAll).toHaveBeenCalledTimes(1);
});

it('활동을 떠났다가 다시 열면 지난 알림에 점이 없고 읽음 요청도 더 보내지 않는다', async () => {
  load.mockImplementation(async () => page([markAll.mock.calls.length ? asRead(reply) : reply]));
  await openAndRead();
  expect(dots()).toHaveLength(1);

  cleanup();
  jest.useFakeTimers();
  openActivity();
  await act(() => jest.advanceTimersByTimeAsync(0));

  expect(screen.getByText(reply.actionText)).toBeVisible();
  expect(dots()).toHaveLength(0);
  expect(load).toHaveBeenCalledTimes(2);
  expect(markAll).toHaveBeenCalledTimes(1);
});

it('지난 목록을 먼저 보여 주되 새 목록을 기다리는 중이나 조회에 실패한 뒤에는 읽음을 요청하지 않는다', async () => {
  jest.useFakeTimers();
  const pending = Promise.withResolvers<unknown>();
  client.setQueryData(listKey, cachedPage([reply]));
  load.mockReturnValue(pending.promise);

  openActivity();
  expect(screen.getByText(reply.actionText)).toBeVisible();
  await waitFor(() => expect(load).toHaveBeenCalledTimes(1));
  expect(markAll).not.toHaveBeenCalled();
  pending.reject(serverError);
  await act(() => jest.advanceTimersByTimeAsync(0));

  expect(client.getQueryState(listKey)?.status).toBe('error');
  expect(screen.getByText(reply.actionText)).toBeVisible();
  expect(markAll).not.toHaveBeenCalled();
});

it('활동을 보는 중 새 알림이 오면 한 번 더 읽고 먼저 본 알림과 새 알림에 모두 점이 남는다', async () => {
  FakeEventSource.install();
  render(<RealtimeConnection />, { wrapper: ReactQueryProvider });
  loadCount.mockResolvedValue(0);
  const later = '2026-12-25T01:53:00Z';
  markAll.mockResolvedValueOnce({ readAt }).mockResolvedValue({ readAt: later });
  load.mockResolvedValueOnce(page([reply])).mockResolvedValue(page([rows[0], asRead(reply)]));
  await openAndRead();
  const initialRequests = markAll.mock.calls.length;

  act(() => FakeEventSource.active[0].receive('notification-unread-count-changed', { unreadCount: 1 }));

  await screen.findByText(rows[0].actionText);
  await waitFor(() => expect(markAll).toHaveBeenCalledTimes(2));
  expect(initialRequests).toBe(1);
  await waitFor(() => expect(client.isMutating()).toBe(0));
  expect(dots()).toHaveLength(2);
  expect(screen.getAllByRole('link', { name: /새 알림/ })).toHaveLength(2);
  expect(cachedReadTimes(listKey)).toEqual([later, readAt]);
  expectUnreadCount(0);
});

it('읽음 저장을 기다리는 동안 온 알림이 서버에 안 읽은 채 남으면 한 번만 더 저장한다', async () => {
  jest.useFakeTimers();
  FakeEventSource.install();
  render(<RealtimeConnection />, { wrapper: ReactQueryProvider });
  const pending = Promise.withResolvers<MarkAllNotificationsReadResponse>();
  const incoming = { ...rows[0], createdAt: '2026-12-25T01:52:01Z' };
  const later = '2026-12-25T01:53:00Z';
  loadCount.mockResolvedValue(1);
  load.mockResolvedValueOnce(page([reply])).mockResolvedValue(page([incoming, reply]));
  markAll.mockReturnValueOnce(pending.promise).mockImplementation(async () => {
    loadCount.mockResolvedValue(0);
    load.mockResolvedValue(page([asRead(incoming, later), asRead(reply)]));
    return { readAt: later };
  });
  openActivity();
  await waitFor(() => expect(markAll).toHaveBeenCalledTimes(1));
  expectUnreadCount(1);

  act(() => FakeEventSource.active[0].receive('notification-unread-count-changed', { unreadCount: 2 }));
  await screen.findByText(incoming.actionText);
  expectUnreadCount(2);
  expect(dots()).toHaveLength(2);
  expect(markAll).toHaveBeenCalledTimes(1);

  load.mockResolvedValue(page([incoming, asRead(reply)]));
  pending.resolve({ readAt });
  await waitFor(() => expect(markAll).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(client.isMutating()).toBe(0));
  await act(() => jest.advanceTimersByTimeAsync(0));

  expectUnreadCount(0);
  expect(markAll).toHaveBeenCalledTimes(2);
});

it('읽음 저장에 실패해도 다시 요청하거나 알리지 않고 목록과 점을 유지한다', async () => {
  jest.useFakeTimers();
  loadCount.mockResolvedValue(2);
  markAll.mockRejectedValue(serverError);
  load.mockResolvedValue(page([reply, rows[0]]));

  await openAndRead();
  expect(markAll).toHaveBeenCalledTimes(1);
  await act(() => jest.runOnlyPendingTimersAsync());

  expect(markAll).toHaveBeenCalledTimes(1);
  expect(screen.getByText(reply.actionText)).toBeVisible();
  expect(screen.getByText(rows[0].actionText)).toBeVisible();
  expect(dots()).toHaveLength(2);
  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.queryByText(failure)).toBeNull();
  expect(toast.getToasts()).toHaveLength(0);
  expectUnreadCount(2);
});

describe('활동에서 읽음 저장을 다시 시도하는 조건', () => {
  const countKey = getMyUnreadNotificationCountQueryKey();
  const flushUpdates = () => act(() => jest.advanceTimersByTimeAsync(0));
  const refetch = async (queryKey: readonly unknown[]) => {
    await client.refetchQueries({ queryKey });
    await flushUpdates();
  };

  beforeEach(() => {
    jest.useFakeTimers();
    load.mockResolvedValue(page([reply]));
    loadCount.mockResolvedValue(1);
    markAll.mockRejectedValue(serverError);
  });

  it.each(['실패한 뒤', '응답을 기다리는 중'])('%s 탭을 바꿨다 돌아와도 다시 요청하지 않는다', async (when) => {
    const pending = when === '응답을 기다리는 중' ? Promise.withResolvers<MarkAllNotificationsReadResponse>() : null;
    if (pending) markAll.mockReturnValueOnce(pending.promise);
    const changeTab = openTab('');
    await waitFor(() => expect(markAll).toHaveBeenCalledTimes(1));
    expect(client.isMutating()).toBe(pending ? 1 : 0);

    changeTab('reply');
    await flushUpdates();
    changeTab('');
    await flushUpdates();
    pending?.reject(serverError);
    await flushUpdates();

    expect(requestedCategories()).toEqual([null, 'REPLY', null]);
    expect(markAll).toHaveBeenCalledTimes(1);
  });

  it('저장 실패 뒤 목록을 다시 읽거나 조회가 실패했다가 성공해도 다시 요청하지 않는다', async () => {
    await openAndRead();
    await refetch(listKey);
    expect(markAll).toHaveBeenCalledTimes(1);

    load.mockRejectedValueOnce(serverError);
    await refetch(listKey);
    expect(client.getQueryState(listKey)?.status).toBe('error');
    await refetch(listKey);

    expect(client.getQueryState(listKey)?.status).toBe('success');
    expect(markAll).toHaveBeenCalledTimes(1);
  });

  it('저장에 실패하고 활동을 떠났다가 다시 열면 한 번 더 요청한다', async () => {
    await openAndRead();
    expect(markAll).toHaveBeenCalledTimes(1);

    cleanup();
    openActivity();
    await flushUpdates();

    expect(markAll).toHaveBeenCalledTimes(2);
  });

  it('저장 실패 뒤 안 읽은 수를 못 받거나 0이 될 때는 기다리고 실제 0에서 늘 때만 한 번 더 요청한다', async () => {
    await openAndRead();
    expect(markAll).toHaveBeenCalledTimes(1);
    loadCount.mockRejectedValueOnce(serverError);
    await client.resetQueries({ queryKey: countKey });
    await flushUpdates();
    expect(client.getQueryData(countKey)).toBeUndefined();
    await refetch(countKey);
    expectUnreadCount(1);
    expect(markAll).toHaveBeenCalledTimes(1);

    loadCount.mockResolvedValueOnce(0);
    await refetch(countKey);
    expectUnreadCount(0);
    expect(markAll).toHaveBeenCalledTimes(1);
    await refetch(countKey);
    expectUnreadCount(1);
    await act(() => jest.runOnlyPendingTimersAsync());
    expect(markAll).toHaveBeenCalledTimes(2);
  });
});

it('사람을 차단한 뒤와 차단을 푼 뒤 각각 안 읽은 수를 다시 조회한다', async () => {
  loadCount.mockResolvedValueOnce(1).mockResolvedValueOnce(0).mockResolvedValueOnce(1);
  const params = { userId: 'author', onSuccess: jest.fn(), onError: jest.fn() };
  const useActions = () => ({ ...useUserBlock(params), ...useUserUnblock(params) });
  const { result } = renderHook(useActions, { wrapper: ReactQueryProvider });
  const { result: count } = renderHook(useGetMyUnreadNotificationCount, { wrapper: ReactQueryProvider });
  await waitFor(() => expect(count.current.data).toBe(1));

  await act(() => result.current.blockUser());
  await waitFor(() => expect(count.current.data).toBe(0));
  expect(loadCount).toHaveBeenCalledTimes(2);

  await act(() => result.current.unblockUser());
  await waitFor(() => expect(count.current.data).toBe(1));
  expect(loadCount).toHaveBeenCalledTimes(3);
  expect(params.onError).not.toHaveBeenCalled();
});

it('멘션이 없으면 멘션 알림이 아직 없다고 안내한다', async () => {
  load.mockResolvedValue(page([]));
  openTab('mention');

  expect(await screen.findByText(mentionEmpty)).toBeVisible();
  expect(requestedCategories()).toEqual(['MENTION']);
});

it('멘션을 불러오는 동안 답글이 흐리게 남고 목록에 처리 중이라고 표시한다', async () => {
  const pending = Promise.withResolvers<unknown>();
  load.mockResolvedValueOnce(page([reply])).mockReturnValueOnce(pending.promise);
  const changeTab = openTab('reply');
  await screen.findByText(reply.actionText);

  changeTab('mention');

  const list = screen.getByRole('list');
  expect(list).toHaveAttribute('aria-busy', 'true');
  expect(list).toHaveClass('opacity-60');
  expect(screen.getByText(reply.actionText)).toBeVisible();
  expect(requestedCategories()).toEqual(['REPLY', 'MENTION']);
  pending.resolve(page([]));
  expect(await screen.findByText(mentionEmpty)).toBeVisible();
  expect(screen.queryByText(reply.actionText)).toBeNull();
});

it('빈 멘션에서 답글로 옮기면 답글이 올 때까지 빈 화면 대신 뼈대를 보여 준다', async () => {
  const pending = Promise.withResolvers<unknown>();
  load.mockResolvedValueOnce(page([])).mockReturnValueOnce(pending.promise);
  const changeTab = openTab('mention');
  await waitFor(() => expect(screen.queryByRole('status', loading)).toBeNull());

  changeTab('reply');

  expect(screen.getByRole('status', loading)).toBeVisible();
  expect(screen.queryByText('답글 알림이 아직 없어요')).toBeNull();
  expect(screen.queryByText(mentionEmpty)).toBeNull();
  pending.resolve(page([reply]));
  const list = await screen.findByRole('list', { name: '답글 알림' });
  expect(list).toHaveTextContent(reply.actionText);
  expect(list).not.toHaveAttribute('aria-busy', 'true');
  expect(list).not.toHaveClass('opacity-60');
});

it('같은 답글 탭도 계정별로 따로 저장하고 계정을 바꾸면 앞 사람의 답글을 바로 숨긴다', async () => {
  const pending = Promise.withResolvers<unknown>();
  load.mockResolvedValueOnce(page([reply])).mockReturnValueOnce(pending.promise);
  openTab('reply');
  await screen.findByText(reply.actionText);

  client.setQueryData(getMeQueryKey(), { data: { id: 'other' } });
  await waitFor(() => expect(screen.queryByText(reply.actionText)).toBeNull());
  pending.resolve(page([]));

  expect(requestedCategories()).toEqual(['REPLY', 'REPLY']);
  await screen.findByText('답글 알림이 아직 없어요');
  for (const viewerId of ['me', 'other']) {
    const queryKey = getNotificationListQueryKey({ size: 20, viewerId });
    expect(client.getQueriesData({ queryKey })).toHaveLength(1);
  }
});

it('답글에서 멘션으로 옮기다 로그인이 만료되면 답글을 숨기고 로그인을 안내한다', async () => {
  load.mockResolvedValueOnce(page([reply])).mockRejectedValueOnce(new ApiError({ httpStatus: 401 }));
  const changeTab = openTab('reply');
  await screen.findByText(reply.actionText);

  changeTab('mention');

  expect(requestedCategories()).toEqual(['REPLY', 'MENTION']);
  expect(await screen.findByRole('heading', { name: '로그인이 필요해요' })).toBeVisible();
  expect(screen.getByRole('button', { name: '로그인' })).toBeEnabled();
  expect(screen.queryByText(reply.actionText)).toBeNull();
  expect(screen.queryByRole('button', retry)).toBeNull();
});

it.each(['새 알림 수신', '차단', '차단 해제'])(
  '%s 뒤에는 보고 있는 답글과 다시 연 추천·전체 목록을 모두 새로 조회한다',
  async (action) => {
    const like = createNotification({
      id: 'like',
      type: 'POST_LIKE',
      category: 'LIKE',
      actionText: '내 글을 추천했어요',
    });
    load
      .mockResolvedValueOnce(page([like, reply]))
      .mockResolvedValueOnce(page([like]))
      .mockResolvedValueOnce(page([reply]));
    const changeTab = openTab('');
    await screen.findByText(reply.actionText);
    changeTab('upvote');
    expect(requestedCategories()).toEqual([null, 'LIKE']);
    await waitFor(() => expect(screen.queryByText(reply.actionText)).toBeNull());
    expect(await screen.findByText(like.actionText)).toBeVisible();
    changeTab('reply');
    await screen.findByText(reply.actionText);
    expect(requestedCategories()).toEqual([null, 'LIKE', 'REPLY']);
    request.mockClear();
    load.mockResolvedValue(page([]));

    if (action === '새 알림 수신') {
      FakeEventSource.install();
      render(<RealtimeConnection />, { wrapper: ReactQueryProvider });
      act(() => FakeEventSource.active[0].receive('notification-unread-count-changed', { unreadCount: 26 }));
    } else {
      const params = { userId: 'author', onSuccess: jest.fn(), onError: jest.fn() };
      const { result } = renderHook(() => ({ ...useUserBlock(params), ...useUserUnblock(params) }), {
        wrapper: ReactQueryProvider,
      });
      await act(async () => {
        if (action === '차단') await result.current.blockUser();
        else await result.current.unblockUser();
      });
      expect(params.onError).not.toHaveBeenCalled();
    }

    await screen.findByText('답글 알림이 아직 없어요');
    changeTab('upvote');
    await screen.findByText('추천 알림이 아직 없어요');
    changeTab('');
    await screen.findByText(empty);
    expect(requestedCategories()).toEqual(expect.arrayContaining(['REPLY', 'LIKE', null]));
  },
);

it('처음에는 20개만 보이고 끝에 닿으면 남은 5개가 순서대로 붙는다', async () => {
  load.mockResolvedValueOnce(first).mockResolvedValueOnce(last);
  const reachEnd = openActivity();
  expect(await screen.findAllByRole('listitem')).toHaveLength(20);
  expect(load.mock.calls).toEqual([[null, '20']]);

  reachEnd();

  await screen.findByText('새 글 25');
  expectAllRows();
  reachEnd();
  expect(load.mock.calls).toEqual([
    [null, '20'],
    ['older+20', '20'],
  ]);
});

it('첫 쪽의 계정이 모두 사라졌으면 빈 화면을 건너뛰고 다음 알림을 보여 준다', async () => {
  const missing = rows.slice(0, 20).map((row) => Object.assign({ ...row }, { actor: null }));
  load.mockResolvedValueOnce(page(missing, 'older+20')).mockResolvedValueOnce(last);
  const reachEnd = openActivity();
  await waitFor(() => expect(screen.queryByRole('status', loading)).toBeNull());

  expect(screen.queryByText(empty)).toBeNull();
  reachEnd();
  expect(await screen.findByText('새 글 21')).toBeVisible();
  expect(screen.getAllByRole('listitem')).toHaveLength(5);
});

it('이어 읽기에 실패하면 앞 행 아래에서 다시 시도를 눌러야 실패한 쪽만 다시 읽는다', async () => {
  load.mockResolvedValueOnce(first).mockRejectedValueOnce(new Error()).mockResolvedValueOnce(last);
  const reachEnd = openActivity();
  await screen.findByText('새 글 20');
  reachEnd();

  const button = await screen.findByRole('button', retry);
  expect(screen.getByText('새 글 20')).toAppearBefore(button);
  expect(screen.getByText(failure)).toBeVisible();
  expect(screen.getAllByRole('listitem')).toHaveLength(20);
  reachEnd();
  expect(load).toHaveBeenCalledTimes(2);
  fireEvent.click(button);

  await screen.findByText('새 글 25');
  expect(load.mock.calls.map(([cursor]) => cursor)).toEqual([null, 'older+20', 'older+20']);
  expect(screen.queryByRole('button', retry)).toBeNull();
});

it('알림이 없으면 방을 둘러보러 갈 수 있다', async () => {
  load.mockResolvedValue(page([]));
  openActivity();

  expect(await screen.findByText(empty)).toBeVisible();
  expect(screen.getByRole('link', { name: '방 둘러보기' })).toHaveAttribute('href', '/rooms');
});

it('처음 읽기에 실패하면 빈 화면 대신 안내와 다시 시도를 보여 주고 누르면 알림을 읽는다', async () => {
  load.mockRejectedValueOnce(new Error()).mockResolvedValueOnce(last);
  openActivity();
  const button = await screen.findByRole('button', retry);
  expect(screen.getByText(failure)).toBeVisible();
  expect(screen.queryByText(empty)).toBeNull();
  expect(screen.queryByRole('link', { name: '방 둘러보기' })).toBeNull();

  fireEvent.click(button);

  expect(await screen.findByText('새 글 21')).toBeVisible();
  expect(load).toHaveBeenCalledTimes(2);
  expect(screen.queryByText(failure)).toBeNull();
});

it('처음 읽는 동안 네 행의 뼈대와 불러오는 중 안내가 있다', () => {
  load.mockReturnValue(new Promise(() => {}));
  openActivity();

  const status = screen.getByRole('status', loading);
  expect(status).toBeVisible();
  expect(Array.from(status.children).filter((row) => row.querySelector('[data-slot="skeleton"]'))).toHaveLength(4);
});

it.each([true, false])(
  '두 쪽을 다시 읽을 때 둘째 쪽이 실패하면 기존 목록과 점을 유지한다 (성공 %s)',
  async (success) => {
    load.mockResolvedValueOnce(first).mockResolvedValueOnce(last);
    const reachEnd = openActivity();
    await screen.findByText('새 글 20');
    reachEnd();
    await screen.findByText('새 글 25');
    const read = rows.map((row) => asRead(row, earlier));
    load.mockResolvedValueOnce(page(read.slice(0, 20), 'refreshed'));
    if (success) load.mockResolvedValueOnce(page(read.slice(20)));
    else load.mockRejectedValueOnce(new Error());

    await client.refetchQueries({ queryKey: getNotificationListQueryKey() });
    expect(load).toHaveBeenCalledTimes(4);
    expect(load.mock.calls[3][0]).toBe('refreshed');

    expectAllRows();
    await waitFor(() => expect(screen.queryAllByTestId('activity-unread-dot')).toHaveLength(success ? 0 : 25));
    expect(screen.queryByText(/알림을 불러오지 못/)).toBeNull();
    expect(screen.queryByRole('button', retry)).toBeNull();
  },
);

it('같은 사람을 맞팔로우한 뒤 목록 앞에 새 알림이 붙어도 누른 행의 결과에 포커스가 남는다', async () => {
  const follow = createNotification();
  const follows = [follow, { ...follow, id: 'again' }];
  client.setQueryData(getUserFollowingsQueryKey('me'), { data: [] });
  load.mockResolvedValueOnce(page(follows)).mockResolvedValue(page([rows[0], ...follows]));
  openActivity();
  const buttons = await screen.findAllByRole('button', { name: '하나 님 맞팔로우' });
  request.mockResolvedValueOnce({}).mockResolvedValueOnce({ data: [{ userId: follow.actor?.id }] });

  fireEvent.click(buttons[1]);
  expect((await screen.findAllByText('맞팔로우함'))[1]).toHaveFocus();
  await client.refetchQueries({ queryKey: getNotificationListQueryKey() });

  await screen.findByText('새 글 1');
  expect(screen.getAllByText('맞팔로우함')[1]).toHaveFocus();
});

it.each([true, false])('계정을 바꾸면 새 응답 전에도 앞 사람의 알림을 숨긴다 (로그아웃 경유 %s)', async (logout) => {
  const pending = Promise.withResolvers<unknown>();
  load.mockResolvedValueOnce(last).mockReturnValue(pending.promise);
  openActivity();
  await screen.findByText('새 글 25');
  if (logout) {
    client.setQueryData(getMeQueryKey(), { data: null });
    await screen.findByText('로그인이 필요해요');
    expect(screen.queryByText('새 글 25')).toBeNull();
  }

  client.setQueryData(getMeQueryKey(), { data: { id: 'other' } });

  await screen.findByText('활동');
  await waitFor(() => expect(screen.queryByText('새 글 25')).toBeNull());
  pending.resolve(page([rows[0]]));
  expect(await screen.findByText('새 글 1')).toBeVisible();
  expect(screen.queryByText('새 글 25')).toBeNull();
});

it.each(['내 정보', '알림 목록'])('%s 조회 중 로그인이 만료되면 다시 로그인할 수 있다', async (target) => {
  load.mockResolvedValueOnce(last);
  openActivity();
  await screen.findByText('새 글 25');

  request.mockRejectedValueOnce(new ApiError({ httpStatus: 401 }));
  await client.refetchQueries({ queryKey: target === '내 정보' ? getMeQueryKey() : getNotificationListQueryKey() });

  await waitFor(() => expect(screen.queryByText('새 글 25')).toBeNull());

  expect(await screen.findByRole('heading', { name: '로그인이 필요해요' })).toBeVisible();
  expect(screen.getByRole('button', { name: '로그인' })).toBeEnabled();
  expect(screen.queryByRole('button', retry)).toBeNull();

  load.mockResolvedValue(page([rows[0]]));
  if (target === '내 정보') {
    await client.refetchQueries({ queryKey: getMeQueryKey() });
    await screen.findByText('활동');
  }
  await client.refetchQueries({ queryKey: getNotificationListQueryKey() });
  expect(await screen.findByText('새 글 1')).toBeVisible();
  expect(screen.queryByText('새 글 25')).toBeNull();
  expect(screen.queryByText('로그인이 필요해요')).toBeNull();
});

const serverError = new ApiError({ httpStatus: 500 });
const cursors = () => load.mock.calls.map(([cursor]) => cursor);

async function failNextPage() {
  const pending = Promise.withResolvers<unknown>();
  load.mockResolvedValueOnce(first).mockReturnValueOnce(pending.promise);
  const reachEnd = openActivity();
  await screen.findByText('새 글 20');
  reachEnd();
  const status = await screen.findByRole('status', loading);
  expect(status.children).toHaveLength(1);
  pending.reject(serverError);
  const button = await screen.findByRole('button', retry);
  expect(cursors()).toEqual([null, 'older+20']);
  return { reachEnd, button };
}

it('목록을 다시 읽는 동안 다시 시도 버튼은 초점을 유지한 채 비활성화되고, 끝나면 최신 커서로 한 번만 요청한다', async () => {
  const { button } = await failNextPage();
  const user = userEvent.setup();
  const refresh = Promise.withResolvers<unknown>();
  load.mockReturnValueOnce(refresh.promise).mockResolvedValueOnce(last);
  button.focus();

  void client.refetchQueries({ queryKey: getNotificationListQueryKey() });
  await waitFor(() => expect(button).toHaveAttribute('aria-disabled', 'true'));
  expect(button).toBeVisible();
  expect(button).toHaveFocus();
  await user.keyboard('{Enter}');
  fireEvent.click(button);
  expect(button).toHaveFocus();
  expect(cursors()).toEqual([null, 'older+20', null]);

  refresh.resolve(page(rows.slice(0, 20), 'updated'));
  await waitFor(() => expect(button).not.toHaveAttribute('aria-disabled', 'true'));
  expect(button).toBeEnabled();
  expect(button).toHaveFocus();
  expect(cursors()).toEqual([null, 'older+20', null]);
  await user.keyboard('{Enter}');
  await screen.findByText('새 글 25');
  expect(cursors()).toEqual([null, 'older+20', null, 'updated']);
});

it.each(['성공', '커서 변경', '실패'])(
  '재조회 뒤에도 다시 시도를 눌러야 최신 커서로 다음 쪽을 한 번만 요청한다 (%s)',
  async (result) => {
    const { reachEnd } = await failNextPage();
    const cursor = result === '커서 변경' ? 'updated' : 'older+20';
    if (result === '실패') load.mockRejectedValueOnce(serverError);
    else load.mockResolvedValueOnce(page(rows.slice(0, 20), cursor));
    load.mockResolvedValueOnce(last);

    // 재조회 결과가 화면과 목록 끝 감지기에 반영된 뒤 다시 끝에 닿는다.
    jest.useFakeTimers();
    await act(async () => {
      await client.refetchQueries({ queryKey: getNotificationListQueryKey() });
      await jest.advanceTimersByTimeAsync(0);
    });
    jest.useRealTimers();
    reachEnd();

    expect(cursors()).toEqual([null, 'older+20', null]);
    expect(screen.getByText('새 글 20')).toBeVisible();
    fireEvent.click(screen.getByRole('button', retry));
    await screen.findByText('새 글 25');
    expect(cursors()).toEqual([null, 'older+20', null, cursor]);
  },
);

it('재조회로 다음 쪽이 없어지면 실패 안내가 사라지고 다음 쪽이 다시 생기면 자동으로 이어 읽는다', async () => {
  const { reachEnd } = await failNextPage();
  load
    .mockResolvedValueOnce(page([rows[0]]))
    .mockResolvedValueOnce(first)
    .mockResolvedValueOnce(last);

  await client.refetchQueries({ queryKey: getNotificationListQueryKey() });
  await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(1));
  expect(screen.queryByRole('button', retry)).toBeNull();
  expect(screen.queryByText(failure)).toBeNull();
  reachEnd();
  expect(cursors()).toEqual([null, 'older+20', null]);

  await client.refetchQueries({ queryKey: getNotificationListQueryKey() });
  await screen.findByText('새 글 20');
  reachEnd();
  expect(await screen.findByText('새 글 25')).toBeVisible();
  expect(cursors()).toEqual([null, 'older+20', null, null, 'older+20']);
});

it.each(['계정 전환', '목록 초기화'])('%s 뒤에는 이전 실패와 관계없이 끝에 닿으면 다음 쪽이 붙는다', async (change) => {
  const { reachEnd } = await failNextPage();
  const refreshed = [{ ...rows[0], actionText: '바뀐 첫 알림' }, ...rows.slice(1, 20)];
  load.mockResolvedValueOnce(page(refreshed, 'older+20')).mockResolvedValueOnce(last);

  if (change === '계정 전환') client.setQueryData(getMeQueryKey(), { data: { id: 'other' } });
  else await client.resetQueries({ queryKey: getNotificationListQueryKey() });
  await screen.findByText('바뀐 첫 알림');
  expect(screen.queryByRole('button', retry)).toBeNull();
  reachEnd();

  expect(await screen.findByText('새 글 25')).toBeVisible();
  expect(cursors()).toEqual([null, 'older+20', null, 'older+20']);
});

it.each(['성공', '실패', '다른 행으로 이동', '빈 곳으로 이동'])(
  '키보드로 다시 시도하면 스크롤 없이 포커스를 이어 가고 옮긴 초점은 그대로 둔다 (%s)',
  async (result) => {
    const { button } = await failNextPage();
    const user = userEvent.setup();
    const pending = Promise.withResolvers<unknown>();
    load.mockReturnValueOnce(pending.promise);
    button.focus();
    const focus = jest.spyOn(HTMLElement.prototype, 'focus');
    const scroll = jest.spyOn(Element.prototype, 'scrollIntoView');

    await user.keyboard('{Enter}');
    const status = await screen.findByRole('status', loading);
    expect(document.activeElement).not.toBe(document.body);
    expect(document.activeElement).toContainElement(status);
    expect(focus.mock.calls.every(([options]) => options?.preventScroll)).toBe(true);
    const other = screen.getAllByRole('link')[0];
    if (result === '다른 행으로 이동') other.focus();
    if (result === '빈 곳으로 이동') await user.click(document.body);
    focus.mockClear();

    if (result === '실패' || result === '빈 곳으로 이동') {
      pending.reject(serverError);
      await screen.findByRole('button', retry);
    } else {
      pending.resolve(last);
      await screen.findByText('새 글 21');
    }

    if (result === '성공') expect(screen.getAllByRole('listitem')[20].contains(document.activeElement)).toBe(true);
    if (result === '실패') expect(screen.getByRole('button', retry)).toHaveFocus();
    if (result === '다른 행으로 이동') expect(other).toHaveFocus();
    if (result === '빈 곳으로 이동') expect(document.body).toHaveFocus();
    if (result.endsWith('이동')) expect(focus).not.toHaveBeenCalled();
    expect(focus.mock.calls.every(([options]) => options?.preventScroll)).toBe(true);
    expect(scroll).not.toHaveBeenCalled();
    expect(cursors()).toEqual([null, 'older+20', 'older+20']);
  },
);
