import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';

import { createNotification } from '@/entities/notification/testing/create-notification';
import type { NotificationListItemResponse } from '@/shared/api/generated';
import { ActivityView } from '@/views/activity/ui/activity-view';

const mockPush = jest.fn();
let mockSearch = '';
jest.mock('next/navigation', () => ({
  usePathname: () => '/activity',
  useRouter: () => ({ push: mockPush }),
  useSearchParams: () => new URLSearchParams(mockSearch),
}));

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

const renderActivityView = (search = '') => {
  mockSearch = search;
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
    mockPush.mockReset();
    document.addEventListener('click', preventNavigation);
    fetchMock.mockReset();
    global.fetch = async (url, options) => {
      if (String(url).endsWith('/api/users/me')) return createJsonResponse({ id: 'me' });
      if (String(url).endsWith('/open-api/users/me/followings')) return createJsonResponse([]);
      return fetchMock(url, options);
    };
  });

  afterEach(() => {
    jest.restoreAllMocks();
    document.removeEventListener('click', preventNavigation);
    global.fetch = originalFetch;
  });

  const getListCategories = () =>
    fetchMock.mock.calls
      .map(([url]) => new URL(String(url)))
      .filter(({ pathname }) => pathname === '/api/notifications')
      .map(({ searchParams }) => searchParams.get('category'));

  it('답글 주소를 열면 답글을 조회하고 추천을 누르면 스크롤을 유지한 채 추천 주소로 간다', async () => {
    respondWithNotifications([unreadComment]);
    renderActivityView('tab=reply');
    await screen.findByText(unreadComment.actionText);
    expect(screen.getByRole('button', { name: '답글', pressed: true })).toBeVisible();
    expect(getListCategories()).toEqual(['REPLY']);

    fireEvent.click(screen.getByRole('button', { name: '추천' }));

    expect(mockPush).toHaveBeenCalledWith('/activity?tab=upvote', { scroll: false });
  });

  it('고른 답글을 다시 누르면 그대로 있고 전체를 누르면 탭 없는 활동 주소로 간다', async () => {
    respondWithNotifications([unreadComment]);
    renderActivityView('tab=reply');
    await screen.findByText(unreadComment.actionText);

    fireEvent.click(screen.getByRole('button', { name: '답글', pressed: true }));
    expect(mockPush).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: '답글', pressed: true })).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: '전체' }));
    expect(mockPush).toHaveBeenCalledWith('/activity', { scroll: false });
  });

  it('모르는 탭 주소를 열면 전체가 선택되고 분류 없이 조회한다', async () => {
    respondWithNotifications([unreadComment]);
    renderActivityView('tab=unknown');

    await screen.findByRole('list', { name: '전체 알림' });
    expect(screen.getByRole('button', { name: '전체', pressed: true })).toBeVisible();
    expect(getListCategories()).toEqual([null]);
  });

  it('에이전트 주소를 열면 칩 여덟 개 중 마지막 에이전트가 보이도록 줄을 민다', async () => {
    const scroll = jest.spyOn(Element.prototype, 'scrollIntoView');
    respondWithNotifications([]);
    renderActivityView('tab=agent');

    await screen.findByRole('heading', { name: '활동' });
    const group = within(screen.getByRole('group', { name: '알림 종류' }));
    expect(group.getAllByRole('button').map((chip) => chip.textContent)).toEqual([
      '전체',
      '답글',
      '멘션',
      '추천',
      '리포스트',
      '팔로우',
      '조직',
      '에이전트',
    ]);
    expect(scroll.mock.contexts).toContain(group.getByRole('button', { name: '에이전트', pressed: true }));
    await waitFor(() => expect(getListCategories()).toEqual(['AGENT']));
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
    '로그인 만료 후 갱신 결과에 따라 목록을 다시 읽거나 로그인을 안내한다 (성공 %s)',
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
      else {
        expect(await screen.findByRole('heading', { name: '로그인이 필요해요' })).toBeVisible();
        expect(screen.getByRole('button', { name: '로그인' })).toBeEnabled();
        expect(screen.queryByRole('button', { name: '다시 시도' })).toBeNull();
      }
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

  it('알림을 불러오지 못했을 때 "다시 시도"를 누르면 알림이 보인다', async () => {
    fetchMock.mockRejectedValue(new Error('API Error: 500'));
    renderActivityView();
    const retryButton = await screen.findByRole('button', { name: '다시 시도' });

    respondWithNotifications([unreadFollow]);
    fireEvent.click(retryButton);

    expect(await screen.findByRole('link', { name: /나를 팔로우해요/ })).toBeInTheDocument();
    expect(screen.queryByText(/알림을 불러오지 못/)).not.toBeInTheDocument();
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
    expect(screen.queryByText(/알림을 불러오지 못/)).not.toBeInTheDocument();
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
