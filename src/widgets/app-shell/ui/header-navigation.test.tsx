import { act, fireEvent, render, screen } from '@testing-library/react';
import { usePathname } from 'next/navigation';

import { getQueryClient, ReactQueryProvider } from '@/shared/api/react-query-provider';
import { Header } from '@/widgets/app-shell/ui/header';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
  usePathname: jest.fn(),
  useSearchParams: () => new URLSearchParams(),
}));

const ME_PATH = '/api/users/me';
const UNREAD_COUNT_PATH = '/api/notifications/unread-count';

const API_DATA: Record<string, unknown> = {
  [ME_PATH]: { id: 'my-id', name: '압록희', email: 'me@example.com', profileImageUrl: '' },
  [UNREAD_COUNT_PATH]: { unreadCount: 1 },
  '/api/notifications': { content: [] },
};

const respondToLoggedInUser = async (input: Parameters<typeof fetch>[0]) => {
  const { pathname } = new URL(String(input));

  return {
    ok: true,
    status: 200,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ status: 200, message: '', data: API_DATA[pathname] }),
  } as Response;
};

const respondToLoggedOutVisitor = async () => {
  const response = { ok: false, status: 401, json: async () => ({ status: 3008 }), clone: () => response };

  return response as unknown as Response;
};

const fetchMock = jest.fn<Promise<Response>, Parameters<typeof fetch>>();

const countRequests = (apiPath: string) =>
  fetchMock.mock.calls.filter(([input]) => new URL(String(input)).pathname === apiPath).length;

const renderHeaderOnPostList = () => {
  jest.mocked(usePathname).mockReturnValue('/posts');
  const { rerender } = render(<Header />, { wrapper: ReactQueryProvider });

  return {
    moveToSearch: () => {
      jest.mocked(usePathname).mockReturnValue('/search');
      rerender(<Header />);
    },
  };
};

const renderLoggedInHeaderOnPostList = async () => {
  const navigation = renderHeaderOnPostList();
  await screen.findByRole('button', { name: '알림' });
  await screen.findByText('1');

  return navigation;
};

const passTime = (milliseconds: number) => act(() => jest.advanceTimersByTimeAsync(milliseconds));

describe('화면을 옮겨도 남아 있는 헤더', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.useFakeTimers();
    fetchMock.mockReset().mockImplementation(respondToLoggedInUser);
    global.fetch = fetchMock;
  });

  afterEach(() => {
    getQueryClient().clear();
    global.fetch = originalFetch;
    jest.useRealTimers();
  });

  it('읽은 지 2분이 지난 뒤 화면을 옮기면 안 읽은 알림 수와 내 정보를 다시 읽는다', async () => {
    const { moveToSearch } = await renderLoggedInHeaderOnPostList();
    await passTime(2 * 60 * 1000);

    moveToSearch();
    await passTime(0);

    expect(countRequests(UNREAD_COUNT_PATH)).toBe(2);
    expect(countRequests(ME_PATH)).toBe(2);
  });

  it('읽은 지 30초 만에 화면을 옮기면 다시 읽지 않는다', async () => {
    const { moveToSearch } = await renderLoggedInHeaderOnPostList();
    await passTime(30 * 1000);

    moveToSearch();
    await passTime(0);

    expect(countRequests(UNREAD_COUNT_PATH)).toBe(1);
    expect(countRequests(ME_PATH)).toBe(1);
  });

  it('알림 창을 연 채 화면을 옮기면 창만 닫히고 알림 버튼은 그대로 보인다', async () => {
    const { moveToSearch } = await renderLoggedInHeaderOnPostList();
    fireEvent.click(screen.getByRole('button', { name: '알림' }));
    expect(await screen.findByText('새 알림이 없습니다.')).toBeInTheDocument();

    moveToSearch();

    expect(screen.queryByText('새 알림이 없습니다.')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '알림' })).toBeInTheDocument();
  });

  it('프로필 메뉴를 연 채 화면을 옮기면 메뉴만 닫히고 메뉴를 여는 버튼은 그대로 보인다', async () => {
    const { moveToSearch } = await renderLoggedInHeaderOnPostList();
    fireEvent.click(screen.getByRole('button', { name: '압록희 내 프로필' }));
    expect(await screen.findByRole('menuitem', { name: '로그아웃' })).toBeInTheDocument();

    moveToSearch();

    expect(screen.queryByRole('menuitem', { name: '로그아웃' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '압록희 내 프로필' })).toBeInTheDocument();
  });

  it('로그아웃한 방문자가 화면을 옮겨도 로그인 버튼이 그대로 보인다', async () => {
    fetchMock.mockImplementation(respondToLoggedOutVisitor);
    const { moveToSearch } = renderHeaderOnPostList();
    await screen.findByRole('button', { name: '로그인' });

    moveToSearch();

    expect(screen.getByRole('button', { name: '로그인' })).toBeInTheDocument();
    await passTime(0);
    expect(screen.getByRole('button', { name: '로그인' })).toBeInTheDocument();
  });
});
