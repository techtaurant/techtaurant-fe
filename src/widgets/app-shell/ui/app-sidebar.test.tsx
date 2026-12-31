import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { usePathname } from 'next/navigation';

import { createJoinedRoom } from '@/entities/room/testing/create-joined-room';
import { getQueryClient, ReactQueryProvider } from '@/shared/api/react-query-provider';
import { stubViewportWidth } from '@/shared/lib/stub-viewport-width';
import { TooltipProvider } from '@/shared/ui/tooltip';
import { AppShell } from '@/widgets/app-shell/ui/app-shell';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
  usePathname: jest.fn(),
  useSearchParams: () => new URLSearchParams(),
}));

const ME_PATH = '/api/users/me';
const ROOMS_PATH = '/api/users/me/rooms';
const UNREAD_COUNT_PATH = '/api/notifications/unread-count';
const ME = { id: 'my-id', name: '압록희', email: 'me@example.com', profileImageUrl: '' };

const createSuccessResponse = (data: unknown) =>
  ({
    ok: true,
    status: 200,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ status: 200, message: '', data }),
  }) as Response;

const createFailureResponse = (httpStatus: number, status: number) => {
  const response = { ok: false, status: httpStatus, json: async () => ({ status }), clone: () => response };

  return response as unknown as Response;
};

let rooms: ReturnType<typeof createJoinedRoom>[];
const fetchMock = jest.fn<Promise<Response>, Parameters<typeof fetch>>();

const respondToLoggedInUser = (unreadCountResponse: Response) => async (input: Parameters<typeof fetch>[0]) => {
  const { pathname } = new URL(String(input));
  if (pathname === ME_PATH) return createSuccessResponse(ME);
  if (pathname === ROOMS_PATH) return createSuccessResponse(rooms);
  if (pathname === UNREAD_COUNT_PATH) return unreadCountResponse;

  throw new Error(`예상하지 못한 요청: ${pathname}`);
};

const respondToLoggedOutVisitor = async () => createFailureResponse(401, 3008);

const countUnreadCountRequests = () =>
  fetchMock.mock.calls.filter(([input]) => new URL(String(input)).pathname === UNREAD_COUNT_PATH).length;

const getActivityLinkName = (unreadCount: number) => (unreadCount > 0 ? '활동 읽지 않은 알림 있음' : '활동');

const waitForAllResponses = () => waitFor(() => expect(getQueryClient().isFetching()).toBe(0));

// 화면을 옮긴 뒤 셸을 다시 그리게 하려면 rerender마다 새 요소를 넘겨야 한다.
const createAppShell = () => (
  <ReactQueryProvider>
    <TooltipProvider>
      <AppShell>본문</AppShell>
    </TooltipProvider>
  </ReactQueryProvider>
);

// jsdom에는 CSS가 없어 768px 미만의 헤더도 함께 잡히므로 사이드바 안에서만 찾는다.
const renderSidebar = () => {
  const { rerender } = render(createAppShell());
  const sidebar = document.getElementById('primary-sidebar');
  expect(sidebar).toBeInTheDocument();

  return {
    sidebar: within(sidebar as HTMLElement),
    moveTo: (pathname: string) => {
      jest.mocked(usePathname).mockReturnValue(pathname);
      rerender(createAppShell());
    },
  };
};

describe('사이드바', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    stubViewportWidth(1440);
    rooms = [createJoinedRoom(), createJoinedRoom({ id: 'other', name: 'Go' })];
    jest.mocked(usePathname).mockReturnValue('/search');
    fetchMock.mockReset().mockImplementation(respondToLoggedInUser(createSuccessResponse({ unreadCount: 0 })));
    global.fetch = fetchMock;
  });

  afterEach(() => {
    getQueryClient().clear();
    global.fetch = originalFetch;
    jest.useRealTimers();
  });

  it('로그인하면 활동 다음에 에이전트와 토큰이 있고 검색 화면에서는 "검색"만 현재 메뉴다', async () => {
    const { sidebar } = renderSidebar();
    await sidebar.findByRole('link', { name: '글쓰기' });

    const menu = within(sidebar.getByRole('navigation', { name: '주 메뉴' }));

    expect(menu.getAllByRole('link').map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      ['홈', '/'],
      ['검색', '/search'],
      ['방', '/rooms'],
      ['활동', '/activity'],
      ['에이전트와 토큰', '/agents'],
      ['글쓰기', '/write'],
    ]);
    expect(menu.getAllByRole('link', { current: 'page' }).map((link) => link.textContent)).toEqual(['검색']);
  });

  it('참여한 방의 안 읽은 수가 모두 0이면 방에 점이 없고 한 방에 1개가 생기면 양쪽 메뉴에 점과 설명이 붙는다', async () => {
    const { sidebar, moveTo } = renderSidebar();
    await sidebar.findByRole('button', { name: /내 프로필/ });
    await waitForAllResponses();
    expect(sidebar.getByRole('link', { name: '방' })).toBeInTheDocument();
    expect(sidebar.queryByTestId('unread-dot-rooms')).not.toBeInTheDocument();

    rooms = [rooms[0], { ...rooms[1], unreadCount: 1 }];
    moveTo('/posts');

    const tabs = within(screen.getByRole('navigation', { name: '하단 메뉴' }));
    for (const menu of [sidebar, tabs]) {
      const link = await menu.findByRole('link', { name: '방 읽지 않은 메시지 있음' });
      expect(within(link).getByTestId('unread-dot-rooms')).toBeInTheDocument();
    }
  });

  it('안 읽은 알림이 1개면 메뉴가 "활동 읽지 않은 알림 있음"으로 읽히고 점이 있다', async () => {
    fetchMock.mockImplementation(respondToLoggedInUser(createSuccessResponse({ unreadCount: 1 })));
    const { sidebar } = renderSidebar();

    const activityLink = await sidebar.findByRole('link', { name: '활동 읽지 않은 알림 있음' });

    expect(within(activityLink).getByTestId('unread-dot-activity')).toBeInTheDocument();
  });

  it.each([
    ['안 읽은 알림이 0개면', createSuccessResponse({ unreadCount: 0 })],
    ['안 읽은 알림 수를 읽지 못하면', createFailureResponse(500, 9999)],
  ])('%s 메뉴 이름이 "활동"이고 점이 없다', async (_, unreadCountResponse) => {
    fetchMock.mockImplementation(respondToLoggedInUser(unreadCountResponse));
    const { sidebar } = renderSidebar();
    await sidebar.findByRole('link', { name: /^활동/ });
    await waitForAllResponses();
    expect(countUnreadCountRequests()).toBeGreaterThan(0);

    expect(sidebar.getByRole('link', { name: '활동' })).toBeInTheDocument();
    expect(sidebar.queryByTestId('unread-dot-activity')).not.toBeInTheDocument();
  });

  it.each([
    { change: '새 알림이 왔으면 점이 생긴다', unreadCount: 0, nextUnreadCount: 1 },
    { change: '알림을 다 읽었으면 점이 사라진다', unreadCount: 1, nextUnreadCount: 0 },
  ])('알림 수를 읽은 지 2분 뒤 화면을 옮기면 한 번만 더 물어, $change', async ({ unreadCount, nextUnreadCount }) => {
    jest.useFakeTimers();
    fetchMock.mockImplementation(respondToLoggedInUser(createSuccessResponse({ unreadCount })));
    const { sidebar, moveTo } = renderSidebar();
    await sidebar.findByRole('link', { name: getActivityLinkName(unreadCount) });
    await waitForAllResponses();
    fetchMock.mockImplementation(respondToLoggedInUser(createSuccessResponse({ unreadCount: nextUnreadCount })));
    await act(() => jest.advanceTimersByTimeAsync(2 * 60 * 1000));

    moveTo('/posts');

    const activityLink = await sidebar.findByRole('link', { name: getActivityLinkName(nextUnreadCount) });
    expect(within(activityLink).queryAllByTestId('unread-dot-activity')).toHaveLength(nextUnreadCount);
    await waitForAllResponses();
    expect(countUnreadCountRequests()).toBe(2);
  });

  it('로그인하지 않으면 메뉴는 홈, 검색, 방뿐이고 맨 아래에 "로그인" 버튼이 있으며, 안 읽은 알림 수를 묻지 않는다', async () => {
    fetchMock.mockImplementation(respondToLoggedOutVisitor);
    const { sidebar } = renderSidebar();
    const loginButton = await sidebar.findByRole('button', { name: '로그인' });
    await waitForAllResponses();

    const menu = within(sidebar.getByRole('navigation', { name: '주 메뉴' }));

    expect(menu.getAllByRole('link').map((link) => link.textContent)).toEqual(['홈', '검색', '방']);
    expect(sidebar.queryByRole('link', { name: '에이전트와 토큰' })).not.toBeInTheDocument();
    expect(sidebar.getAllByRole('button').at(-1)).toBe(loginButton);
    expect(countUnreadCountRequests()).toBe(0);
    expect(fetchMock.mock.calls.some(([url]) => new URL(String(url)).pathname === ROOMS_PATH)).toBe(false);
    expect(sidebar.queryByText('참여한 방')).not.toBeInTheDocument();
  });

  it('프로필 메뉴를 연 채 화면을 옮기면 메뉴만 닫히고 메뉴를 여는 버튼은 그대로 있다', async () => {
    const { sidebar, moveTo } = renderSidebar();
    fireEvent.click(await sidebar.findByRole('button', { name: '압록희 내 프로필' }));
    expect(await screen.findByRole('menuitem', { name: '로그아웃' })).toBeInTheDocument();

    moveTo('/posts');

    expect(screen.queryByRole('menuitem', { name: '로그아웃' })).not.toBeInTheDocument();
    expect(sidebar.getByRole('button', { name: '압록희 내 프로필' })).toBeInTheDocument();
  });
});
