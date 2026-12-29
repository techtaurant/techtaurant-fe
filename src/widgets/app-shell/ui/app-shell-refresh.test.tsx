import { act, render, screen, within } from '@testing-library/react';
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

const fetchMock = jest.fn<Promise<Response>, Parameters<typeof fetch>>();

const respondWithUnreadCount = (unreadCount: number) => {
  const dataByPath: Record<string, unknown> = {
    [ME_PATH]: { id: 'my-id', name: '압록희', email: 'me@example.com', profileImageUrl: '' },
    [UNREAD_COUNT_PATH]: { unreadCount },
  };
  fetchMock.mockImplementation(
    async (input) =>
      ({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ status: 200, message: '', data: dataByPath[new URL(String(input)).pathname] }),
      }) as Response,
  );
};

const countRequests = (apiPath: string) =>
  fetchMock.mock.calls.filter(([input]) => new URL(String(input)).pathname === apiPath).length;

const passTime = (milliseconds: number) => act(() => jest.advanceTimersByTimeAsync(milliseconds));

// 화면을 옮긴 뒤 셸을 다시 그리게 하려면 rerender마다 새 요소를 넘겨야 한다.
const createAppShell = () => (
  <ReactQueryProvider>
    <TooltipProvider>
      <AppShell>본문</AppShell>
    </TooltipProvider>
  </ReactQueryProvider>
);

const renderShellOnPostList = async () => {
  jest.mocked(usePathname).mockReturnValue('/posts');
  const { rerender } = render(createAppShell());
  await passTime(10);

  return {
    moveToSearch: async () => {
      jest.mocked(usePathname).mockReturnValue('/search');
      rerender(createAppShell());
      await passTime(10);
    },
  };
};

describe('화면을 옮겨도 남아 있는 앱 셸', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.useFakeTimers();
    fetchMock.mockReset();
    respondWithUnreadCount(0);
    global.fetch = fetchMock;
  });

  afterEach(() => {
    getQueryClient().clear();
    global.fetch = originalFetch;
    jest.useRealTimers();
  });

  describe.each([
    { width: 390, menuName: '하단 메뉴' },
    { width: 1440, menuName: '주 메뉴' },
  ])('폭 $width의 화면', ({ width, menuName }) => {
    beforeEach(() => stubViewportWidth(width));

    it(`읽은 지 2분이 지난 뒤 화면을 옮기면 안 읽은 알림 수와 내 정보를 한 번씩 다시 읽어, "${menuName}"의 활동에 점이 생긴다`, async () => {
      const { moveToSearch } = await renderShellOnPostList();
      const menu = within(screen.getByRole('navigation', { name: menuName }));
      expect(menu.getByRole('link', { name: '활동' })).toBeInTheDocument();
      respondWithUnreadCount(1);
      await passTime(2 * 60 * 1000);

      await moveToSearch();

      expect(menu.getByRole('link', { name: '활동 읽지 않은 알림 있음' })).toBeInTheDocument();
      expect(countRequests(UNREAD_COUNT_PATH)).toBe(2);
      expect(countRequests(ME_PATH)).toBe(2);
    });

    it('읽은 지 30초 만에 화면을 옮기면 다시 읽지 않는다', async () => {
      const { moveToSearch } = await renderShellOnPostList();
      await passTime(30 * 1000);

      await moveToSearch();

      expect(countRequests(UNREAD_COUNT_PATH)).toBe(1);
      expect(countRequests(ME_PATH)).toBe(1);
    });
  });

  it('앱바는 본문(main) 밖에 있다', async () => {
    await renderShellOnPostList();

    expect(screen.getByRole('main')).not.toContainElement(screen.getByTestId('mobile-app-bar'));
  });
});
