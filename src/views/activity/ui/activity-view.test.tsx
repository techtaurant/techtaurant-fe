import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import type { NotificationListItemResponse } from '@/shared/api/generated';
import { ActivityView } from '@/views/activity/ui/activity-view';

const mockPush = jest.fn();

jest.mock('next/navigation', () => ({ useRouter: () => ({ push: mockPush }) }));

const FOLLOWER_ID = 'c7e2b4d8-1f69-4e03-8d5a-2b9c6a7f3e41';
const POST_ID = '0b9f5c1e-3d2a-4c77-9a41-6f0e2d8b7c15';

const unreadFollow: NotificationListItemResponse = {
  id: 'unread-follow',
  type: 'FOLLOW',
  category: 'FOLLOW',
  payloadHtml: '<strong>하나</strong>님이 팔로우했습니다',
  actionText: '나를 팔로우해요',
  thumbnailUrl: '',
  isRead: false,
  createdAt: '2026-12-25T01:52:00Z',
  arguments: [{ targetType: 'USER', targetId: FOLLOWER_ID }],
};
const unreadComment: NotificationListItemResponse = {
  ...unreadFollow,
  id: 'unread-comment',
  type: 'POST_COMMENT',
  category: 'REPLY',
  payloadHtml: '<strong>두리</strong>님이 댓글을 남겼습니다',
  actionText: '내 글에 댓글을 남겼어요',
  arguments: [{ targetType: 'POST', targetId: POST_ID }],
};
const readLike: NotificationListItemResponse = {
  ...unreadFollow,
  id: 'read-like',
  type: 'POST_LIKE',
  category: 'LIKE',
  payloadHtml: '<strong>세리</strong>님이 글을 추천했습니다',
  actionText: '내 글을 추천했어요',
  isRead: true,
  arguments: [{ targetType: 'POST', targetId: POST_ID }],
};
const unreadOrganizationInvite: NotificationListItemResponse = {
  ...unreadFollow,
  id: 'unread-organization-invite',
  type: 'ORGANIZATION_INVITE',
  category: 'ORGANIZATION',
  payloadHtml: '<strong>나리</strong>님이 조직에 초대했습니다',
  actionText: '조직에 초대했어요',
  arguments: [{ targetType: 'ORGANIZATION', targetId: '3f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f' }],
};

const createJsonResponse = (data: unknown) =>
  ({
    ok: true,
    status: 200,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ status: 200, message: '', data }),
  }) as unknown as Response;

const renderActivityView = () => {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ActivityView />
    </QueryClientProvider>,
  );
};

describe('활동 화면', () => {
  const originalFetch = global.fetch;
  const fetchMock = jest.fn<Promise<Response>, Parameters<typeof fetch>>();

  const respondWithNotifications = (notifications: NotificationListItemResponse[]) => {
    const unreadCount = notifications.filter(({ isRead }) => !isRead).length;

    fetchMock.mockImplementation(async (url) => {
      if (String(url).endsWith('/api/notifications/read')) return createJsonResponse({ notifications: [] });
      if (String(url).endsWith('/api/notifications/unread-count')) return createJsonResponse({ unreadCount });

      return createJsonResponse({ content: notifications, hasNext: false, size: 20 });
    });
  };

  const getReadRequestBodies = () =>
    fetchMock.mock.calls
      .filter(([url]) => String(url).endsWith('/api/notifications/read'))
      .map(([, requestInit]) => JSON.parse(String(requestInit?.body)));

  const getListRequestCount = () =>
    fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/api/notifications?size=20')).length;

  beforeEach(() => {
    mockPush.mockReset();
    global.fetch = fetchMock.mockReset();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('안 읽은 팔로우 알림을 누르면 그 알림만 읽음으로 바꾸고 팔로우한 사람의 화면으로 간다', async () => {
    respondWithNotifications([unreadComment, unreadFollow]);
    renderActivityView();

    fireEvent.click(await screen.findByRole('button', { name: /팔로우했습니다/ }));

    await waitFor(() => expect(getReadRequestBodies()).toEqual([{ notificationIds: [unreadFollow.id] }]));
    expect(mockPush.mock.calls).toEqual([[`/users/${FOLLOWER_ID}`]]);
  });

  it('"모두 읽음"을 누르면 안 읽은 알림만 읽음으로 바꾼다', async () => {
    respondWithNotifications([unreadFollow, readLike, unreadComment]);
    renderActivityView();
    await screen.findByRole('button', { name: /팔로우했습니다/ });
    const markAllAsReadButton = screen.getByRole('button', { name: '모두 읽음' });
    await waitFor(() => expect(markAllAsReadButton).toBeEnabled());

    fireEvent.click(markAllAsReadButton);

    await waitFor(() =>
      expect(getReadRequestBodies()).toEqual([{ notificationIds: [unreadFollow.id, unreadComment.id] }]),
    );
  });

  it('안 읽은 알림이 없으면 "모두 읽음"을 누를 수 없다', async () => {
    respondWithNotifications([readLike]);
    renderActivityView();

    await screen.findByRole('button', { name: /글을 추천했습니다/ });

    expect(screen.getByRole('button', { name: '모두 읽음' })).toBeDisabled();
  });

  it('알림이 하나도 없으면 새 알림이 없다고 알린다', async () => {
    respondWithNotifications([]);
    renderActivityView();

    expect(await screen.findByText('새 알림이 없습니다.')).toBeInTheDocument();
  });

  it('알림을 불러오지 못하면 비었다고 하지 않고 실패를 알린다', async () => {
    fetchMock.mockRejectedValue(new Error('API Error: 500'));
    renderActivityView();

    expect(await screen.findByText('알림을 불러오지 못했습니다.')).toBeInTheDocument();
    expect(screen.queryByText('새 알림이 없습니다.')).not.toBeInTheDocument();
  });

  it('알림을 불러오지 못했을 때 "다시 시도"를 누르면 알림이 보인다', async () => {
    fetchMock.mockRejectedValue(new Error('API Error: 500'));
    renderActivityView();
    const retryButton = await screen.findByRole('button', { name: '다시 시도' });

    respondWithNotifications([unreadFollow]);
    fireEvent.click(retryButton);

    expect(await screen.findByRole('button', { name: /팔로우했습니다/ })).toBeInTheDocument();
    expect(screen.queryByText('알림을 불러오지 못했습니다.')).not.toBeInTheDocument();
  });

  it('이미 보이는 알림은 다시 불러오다 실패해도 그대로 있다', async () => {
    respondWithNotifications([unreadFollow]);
    renderActivityView();
    await screen.findByRole('button', { name: /팔로우했습니다/ });
    const markAllAsReadButton = screen.getByRole('button', { name: '모두 읽음' });
    await waitFor(() => expect(markAllAsReadButton).toBeEnabled());

    fetchMock.mockImplementation(async (url) => {
      if (String(url).endsWith('/api/notifications/read')) return createJsonResponse({ notifications: [] });

      throw new Error('API Error: 500');
    });
    fireEvent.click(markAllAsReadButton);
    await waitFor(() => expect(getListRequestCount()).toBe(2));
    await waitFor(() => expect(markAllAsReadButton).toBeEnabled());

    expect(screen.getByRole('button', { name: /팔로우했습니다/ })).toBeInTheDocument();
    expect(screen.queryByText('알림을 불러오지 못했습니다.')).not.toBeInTheDocument();
  });

  it('조직 알림은 눌러도 옮겨 가지 않고 읽음으로 바꾸지 않는다', async () => {
    respondWithNotifications([unreadOrganizationInvite, unreadFollow]);
    renderActivityView();

    fireEvent.click(await screen.findByRole('button', { name: /초대했습니다/ }));
    // 읽음 요청은 누른 뒤에 나가므로, 뒤이어 누른 팔로우 알림의 요청까지 기다려 그것만 나갔는지 본다.
    fireEvent.click(screen.getByRole('button', { name: /팔로우했습니다/ }));

    await waitFor(() => expect(getReadRequestBodies()).toContainEqual({ notificationIds: [unreadFollow.id] }));
    expect(getReadRequestBodies()).toHaveLength(1);
    expect(mockPush.mock.calls).toEqual([[`/users/${FOLLOWER_ID}`]]);
  });
});
