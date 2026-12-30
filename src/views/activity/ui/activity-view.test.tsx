import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';

import { createNotification } from '@/entities/notification/testing/create-notification';
import type { NotificationListItemResponse } from '@/shared/api/generated';
import { ActivityView } from '@/views/activity/ui/activity-view';
jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn() }) }));

const FOLLOWER_ID = 'c7e2b4d8-1f69-4e03-8d5a-2b9c6a7f3e41';
const POST_ID = '0b9f5c1e-3d2a-4c77-9a41-6f0e2d8b7c15';

const unreadFollow = createNotification({ arguments: [{ targetType: 'USER', targetId: FOLLOWER_ID }] });
const unreadComment = createNotification({
  id: 'unread-comment',
  type: 'POST_COMMENT',
  category: 'REPLY',
  actionText: '내 글에 댓글을 남겼어요',
  arguments: [{ targetType: 'POST', targetId: POST_ID }],
});
const readLike = createNotification({
  id: 'read-like',
  type: 'POST_LIKE',
  category: 'LIKE',
  actionText: '내 글을 추천했어요',
  isRead: true,
  arguments: [{ targetType: 'POST', targetId: POST_ID }],
});
const unreadOrganizationInvite = createNotification({
  id: 'unread-organization-invite',
  type: 'ORGANIZATION_INVITE',
  category: 'ORGANIZATION',
  actionText: '조직에 초대했어요',
  arguments: [{ targetType: 'ORGANIZATION', targetId: '3f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f' }],
});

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

  const preventNavigation = (event: MouseEvent) => event.preventDefault();
  beforeEach(() => {
    document.addEventListener('click', preventNavigation);
    fetchMock.mockReset();
    global.fetch = async (url, options) => {
      if (String(url).endsWith('/api/users/me')) return createJsonResponse({ id: 'me' });
      if (String(url).endsWith('/open-api/users/me/followings')) return createJsonResponse([]);
      return fetchMock(url, options);
    };
  });

  afterEach(() => {
    document.removeEventListener('click', preventNavigation);
    global.fetch = originalFetch;
  });

  it('행동한 계정이 사라진 알림만 빼고 안 읽은 행에만 점과 새 알림 안내를 둔다', async () => {
    const missing = Object.assign(createNotification({ id: 'gone' }), { actor: null });
    respondWithNotifications([unreadFollow, missing, readLike]);
    renderActivityView();

    const rows = within(await screen.findByRole('list', { name: '전체 알림' }));
    await rows.findByRole('link', { name: /나를 팔로우해요/ });
    const items = rows.getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(within(items[0]).getByTestId('activity-unread-dot')).toBeVisible();
    expect(within(items[0]).getByRole('link')).toHaveAccessibleName(/, 새 알림/);
    expect(within(items[1]).queryByTestId('activity-unread-dot')).toBeNull();
    const read = within(items[1]).getByRole('link', { name: /추천했어요/ });
    expect(read).not.toHaveAccessibleName(/새 알림/);
    fireEvent.click(read);
    await waitFor(() => expect(screen.getByRole('button', { name: '모두 읽음' })).toBeEnabled());
    expect(getReadRequestBodies()).toEqual([]);
  });

  it('볼 수 없는 글은 본문 없이 남은 글 주소로 연결한다', async () => {
    respondWithNotifications([Object.assign({ ...readLike }, { contentPreview: null, placeText: null })]);
    renderActivityView();
    const link = await screen.findByRole('link', { name: /내 글을 추천했어요/ });
    expect(link).toHaveAttribute('href', `/posts/${POST_ID}`);
    expect(link.querySelector('[data-slot="item-description"]')).toBeNull();
    expect(link).not.toHaveTextContent('·');
  });

  it.each([true, false])(
    '로그인 만료 후 갱신 결과에 따라 목록을 다시 읽거나 실패를 알린다 (성공 %s)',
    async (success) => {
      const expired = {
        ok: false,
        status: 401,
        json: async () => ({ status: 3003 }),
        clone: () => expired,
      } as unknown as Response;
      let refreshes = 0;
      fetchMock.mockImplementation(async (url) => {
        if (String(url).endsWith('/api/notifications/unread-count')) return createJsonResponse({ unreadCount: 1 });
        if (String(url).endsWith('/open-api/auth/refresh')) {
          refreshes++;
          return success ? createJsonResponse(null) : expired;
        }
        return refreshes ? createJsonResponse({ content: [unreadFollow] }) : expired;
      });
      renderActivityView();
      if (success) expect(await screen.findByRole('link', { name: /나를 팔로우해요/ })).toBeVisible();
      else expect(await screen.findByText('알림을 불러오지 못했습니다.')).toBeVisible();
      expect(refreshes).toBe(1);
      expect(getListRequestCount()).toBe(success ? 2 : 1);
      expect(getReadRequestBodies()).toEqual([]);
    },
  );

  it('안 읽은 팔로우 알림을 누르면 그 알림만 읽음으로 바꾸고 팔로우한 사람의 화면으로 간다', async () => {
    respondWithNotifications([unreadComment, unreadFollow]);
    renderActivityView();

    const link = await screen.findByRole('link', { name: /나를 팔로우해요/ });
    expect(link).toHaveAttribute('href', `/users/${FOLLOWER_ID}`);
    respondWithNotifications([unreadComment, { ...unreadFollow, isRead: true }]);
    fireEvent.click(link);

    await waitFor(() => expect(getReadRequestBodies()).toEqual([{ notificationIds: [unreadFollow.id] }]));
    await waitFor(() => expect(link).not.toHaveAccessibleName(/새 알림/));
    expect(getListRequestCount()).toBe(2);
    const all = screen.getByRole('button', { name: '모두 읽음' });
    await waitFor(() => expect(all).toBeEnabled());
    respondWithNotifications([
      { ...unreadComment, isRead: true },
      { ...unreadFollow, isRead: true },
    ]);
    fireEvent.click(all);
    await waitFor(() =>
      expect(getReadRequestBodies()).toEqual([
        { notificationIds: [unreadFollow.id] },
        { notificationIds: [unreadComment.id] },
      ]),
    );
    await waitFor(() => expect(screen.queryByTestId('activity-unread-dot')).toBeNull());
    expect(getListRequestCount()).toBe(3);
  });

  it('"모두 읽음"을 누르면 안 읽은 알림만 읽음으로 바꾼다', async () => {
    respondWithNotifications([unreadFollow, readLike, unreadComment]);
    renderActivityView();
    await screen.findByRole('link', { name: /나를 팔로우해요/ });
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

    await screen.findByRole('link', { name: /내 글을 추천했어요/ });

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

    expect(await screen.findByRole('link', { name: /나를 팔로우해요/ })).toBeInTheDocument();
    expect(screen.queryByText('알림을 불러오지 못했습니다.')).not.toBeInTheDocument();
  });

  it('이미 보이는 알림은 다시 불러오다 실패해도 그대로 있다', async () => {
    respondWithNotifications([unreadFollow]);
    renderActivityView();
    await screen.findByRole('link', { name: /나를 팔로우해요/ });
    const markAllAsReadButton = screen.getByRole('button', { name: '모두 읽음' });
    await waitFor(() => expect(markAllAsReadButton).toBeEnabled());

    fetchMock.mockImplementation(async (url) => {
      if (String(url).endsWith('/api/notifications/read')) return createJsonResponse({ notifications: [] });

      throw new Error('API Error: 500');
    });
    fireEvent.click(markAllAsReadButton);
    await waitFor(() => expect(getListRequestCount()).toBe(2));
    await waitFor(() => expect(markAllAsReadButton).toBeEnabled());

    expect(screen.getByRole('link', { name: /나를 팔로우해요/ })).toBeInTheDocument();
    expect(screen.queryByText('알림을 불러오지 못했습니다.')).not.toBeInTheDocument();
  });

  it('조직 초대와 팔로우를 차례로 누르면 각각 읽음으로 바꾸고 조직과 프로필로 간다', async () => {
    respondWithNotifications([unreadOrganizationInvite, unreadFollow]);
    renderActivityView();

    const invite = await screen.findByRole('link', { name: /조직에 초대했어요/ });
    const follow = screen.getByRole('link', { name: /나를 팔로우해요/ });
    expect(invite).toHaveAttribute('href', '/orgs/3f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f');
    expect(follow).toHaveAttribute('href', `/users/${FOLLOWER_ID}`);
    fireEvent.click(invite);
    fireEvent.click(follow);

    await waitFor(() =>
      expect(getReadRequestBodies()).toEqual([
        { notificationIds: [unreadOrganizationInvite.id] },
        { notificationIds: [unreadFollow.id] },
      ]),
    );
  });
});
