import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { usePathname } from 'next/navigation';
import type { ComponentProps } from 'react';

import { startGoogleLogin, useGetMe } from '@/entities/user';
import { MobileTabBar } from '@/widgets/app-shell/ui/mobile-tab-bar';

jest.mock('next/navigation', () => ({ usePathname: jest.fn() }));
// Next.js의 Link는 누르기를 늘 가로채 스스로 화면을 옮긴다. 탭이 이동을 막았는지 보려고 보통의 링크로 바꾼다.
jest.mock('next/link', () => ({ __esModule: true, default: (props: ComponentProps<'a'>) => <a {...props} /> }));
jest.mock('@/entities/user/api/use-get-me', () => ({ useGetMe: jest.fn() }));
jest.mock('@/entities/user/lib/start-google-login', () => ({ startGoogleLogin: jest.fn() }));

const LOGIN_STATES = {
  checking: { data: undefined, isFetched: false, isPending: true },
  loggedOut: { data: undefined, isFetched: true, isPending: false },
  loggedIn: { data: { id: 'my-id' }, isFetched: true, isPending: false },
};

const renderTabBar = ({
  loginState,
  hasUnread = false,
}: {
  loginState: keyof typeof LOGIN_STATES;
  hasUnread?: boolean;
}) => {
  jest.mocked(useGetMe).mockReturnValue(LOGIN_STATES[loginState] as ReturnType<typeof useGetMe>);
  const unreadKinds = { activity: hasUnread, rooms: false };
  render(<MobileTabBar unreadKinds={unreadKinds} />);

  return within(screen.getByRole('navigation', { name: '하단 메뉴' }));
};

// 링크를 누르고 브라우저가 열려던 주소를 돌려준다. 탭이 이동을 막았으면 undefined다.
const followLink = (link: HTMLElement) => {
  let openedPath: string | null | undefined;
  const recordNavigation = (event: MouseEvent) => {
    if (!event.defaultPrevented) openedPath = link.getAttribute('href');
    // jsdom은 화면을 옮기지 못한다.
    event.preventDefault();
  };
  window.addEventListener('click', recordNavigation, { once: true });
  fireEvent.click(link);

  return openedPath;
};

describe('하단 탭', () => {
  beforeEach(() => {
    jest.mocked(usePathname).mockReturnValue('/search');
    jest.mocked(startGoogleLogin).mockClear();
  });

  it('로그인한 사람에게 홈, 검색, 방, 글쓰기, 활동, 프로필이 순서대로 있고, 검색 화면에서는 "검색"만 현재 탭이다', () => {
    const tabBar = renderTabBar({ loginState: 'loggedIn' });

    expect(tabBar.getAllByRole('link').map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      ['홈', '/'],
      ['검색', '/search'],
      ['방', '/rooms'],
      ['글쓰기', '/write'],
      ['활동', '/activity'],
      ['프로필', '/users/my-id'],
    ]);
    expect(tabBar.getAllByRole('link', { current: 'page' }).map((link) => link.textContent)).toEqual(['검색']);
  });

  it.each(['/rooms', '/rooms/room-id'])('%s에서는 "방"만 현재 탭이다', (pathname) => {
    jest.mocked(usePathname).mockReturnValue(pathname);
    const tabBar = renderTabBar({ loginState: 'loggedOut' });

    expect(tabBar.queryAllByRole('link', { current: 'page' }).map((link) => link.textContent)).toEqual(['방']);
  });

  it('안 읽은 알림이 있으면 "활동"에만 점이 붙고 "활동 읽지 않은 알림 있음"으로 읽힌다', () => {
    const tabBar = renderTabBar({ loginState: 'loggedIn', hasUnread: true });

    const activityTab = tabBar.getByRole('link', { name: '활동 읽지 않은 알림 있음' });
    expect(within(activityTab).getByTestId('unread-dot-activity')).toBeInTheDocument();
    expect(tabBar.getAllByTestId('unread-dot-activity')).toHaveLength(1);
  });

  it.each([
    ['글쓰기', '/write'],
    ['활동', '/activity'],
  ])('로그인하지 않은 사람이 "%s" 탭을 누르면 구글 로그인이 시작되고, 로그인하면 %s로 돌아온다', (name, path) => {
    const tabBar = renderTabBar({ loginState: 'loggedOut' });

    expect(followLink(tabBar.getByRole('link', { name }))).toBeUndefined();

    expect(jest.mocked(startGoogleLogin).mock.calls).toEqual([[path]]);
  });

  it.each([
    ['글쓰기', '/write'],
    ['활동', '/activity'],
  ])('로그인 상태를 확인하는 중에 "%s" 탭을 누르면 로그인을 시작하지 않고 %s로 이동한다', (name, path) => {
    const tabBar = renderTabBar({ loginState: 'checking' });

    expect(followLink(tabBar.getByRole('link', { name }))).toBe(path);

    expect(startGoogleLogin).not.toHaveBeenCalled();
  });

  it('내 주소를 모르는 "프로필"은 버튼이다. 로그인을 확인하는 중에는 아무 일이 없고, 로그인하지 않았으면 로그인하고 지금 화면으로 돌아온다', () => {
    fireEvent.click(renderTabBar({ loginState: 'checking' }).getByRole('button', { name: '프로필' }));
    expect(startGoogleLogin).not.toHaveBeenCalled();
    cleanup();

    fireEvent.click(renderTabBar({ loginState: 'loggedOut' }).getByRole('button', { name: '프로필' }));
    // 돌아올 주소를 주지 않으면 지금 화면으로 돌아온다.
    expect(jest.mocked(startGoogleLogin).mock.calls).toEqual([[]]);
  });
});
