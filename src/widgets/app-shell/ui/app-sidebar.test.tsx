import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { usePathname } from 'next/navigation';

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

const fetchMock = jest.fn<Promise<Response>, Parameters<typeof fetch>>();

const respondToLoggedInUser = async (input: Parameters<typeof fetch>[0]) => {
  const { pathname } = new URL(String(input));
  if (pathname === ME_PATH) return createSuccessResponse(ME);
  if (pathname === UNREAD_COUNT_PATH) return createSuccessResponse({ unreadCount: 0 });

  throw new Error(`예상하지 못한 요청: ${pathname}`);
};

const respondToLoggedOutVisitor = async () => createFailureResponse(401, 3008);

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
    jest.mocked(usePathname).mockReturnValue('/search');
    fetchMock.mockReset().mockImplementation(respondToLoggedInUser);
    global.fetch = fetchMock;
  });

  afterEach(() => {
    getQueryClient().clear();
    global.fetch = originalFetch;
  });

  it('로그인한 사람의 검색 화면에서는 홈, 검색, 활동, 글쓰기 순서로 있고 "검색"만 현재 메뉴다', async () => {
    const { sidebar } = renderSidebar();
    await sidebar.findByRole('link', { name: '글쓰기' });

    const menu = within(sidebar.getByRole('navigation', { name: '주 메뉴' }));

    expect(menu.getAllByRole('link').map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      ['홈', '/'],
      ['검색', '/search'],
      ['활동', '/activity'],
      ['글쓰기', '/write'],
    ]);
    expect(menu.getAllByRole('link', { current: 'page' }).map((link) => link.textContent)).toEqual(['검색']);
  });

  it('로그인하지 않으면 메뉴는 홈과 검색뿐이고 맨 아래에 "로그인" 버튼이 있다', async () => {
    fetchMock.mockImplementation(respondToLoggedOutVisitor);
    const { sidebar } = renderSidebar();
    const loginButton = await sidebar.findByRole('button', { name: '로그인' });
    await waitForAllResponses();

    const menu = within(sidebar.getByRole('navigation', { name: '주 메뉴' }));

    expect(menu.getAllByRole('link').map((link) => link.textContent)).toEqual(['홈', '검색']);
    expect(sidebar.getAllByRole('button').at(-1)).toBe(loginButton);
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
