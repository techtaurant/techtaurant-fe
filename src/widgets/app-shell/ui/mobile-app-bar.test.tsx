import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { usePathname } from 'next/navigation';

import { useGetMe } from '@/entities/user';
import { ReactQueryProvider } from '@/shared/api/react-query-provider';
import { stubViewportWidth } from '@/shared/lib/stub-viewport-width';
import { MobileAppBar } from '@/widgets/app-shell/ui/mobile-app-bar';

jest.mock('next/navigation', () => ({ usePathname: jest.fn() }));
jest.mock('@/entities/user/api/use-get-me', () => ({
  ...jest.requireActual('@/entities/user/api/use-get-me'),
  useGetMe: jest.fn(),
}));

const ME = { id: 'my-id', name: '압록희', handle: 'amnokhee', email: 'me@example.com', profileImageUrl: '' };

const setLogin = (login: { data?: typeof ME; isFetched: boolean; isPending: boolean }) => {
  jest.mocked(useGetMe).mockReturnValue(login as ReturnType<typeof useGetMe>);
};

const renderAppBar = (pathname: string) => {
  jest.mocked(usePathname).mockReturnValue(pathname);
  const { rerender } = render(<MobileAppBar onProfileEditOpen={jest.fn()} />, { wrapper: ReactQueryProvider });

  return {
    moveTo: (nextPathname: string) => {
      jest.mocked(usePathname).mockReturnValue(nextPathname);
      rerender(<MobileAppBar onProfileEditOpen={jest.fn()} />);
    },
  };
};

describe('모바일 앱바', () => {
  beforeEach(() => stubViewportWidth(390));

  it('로그인하지 않은 사람에게는 첫 화면으로 가는 "Buzzet 홈" 링크와 "로그인" 버튼이 있고, 화면을 옮겨도 그대로 있다', () => {
    setLogin({ isFetched: true, isPending: false });
    const { moveTo } = renderAppBar('/posts');
    expect(screen.getByRole('link', { name: 'Buzzet 홈' })).toHaveAttribute('href', '/');
    expect(screen.getByRole('button', { name: '로그인' })).toBeInTheDocument();

    // 로그인하지 않은 사람은 보관된 내 정보가 없어, 다시 조회할 때마다 isPending이 된다.
    setLogin({ isFetched: true, isPending: true });
    moveTo('/search');

    expect(screen.getByRole('button', { name: '로그인' })).toBeInTheDocument();
  });

  it('로그인 상태를 확인하는 중에는 로그인 버튼이나 내 메뉴 대신 확인 중이라고 알린다', () => {
    setLogin({ isFetched: false, isPending: true });
    renderAppBar('/posts');

    expect(screen.getByRole('status')).toHaveTextContent('로그인 상태를 확인하는 중입니다.');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('로그인한 사람의 내 프로필 화면에서는 글자가 화면 제목 "프로필"뿐이고, 글 화면으로 옮기면 제목이 없다', () => {
    setLogin({ data: ME, isFetched: true, isPending: false });
    const { moveTo } = renderAppBar('/users/my-id');
    expect(screen.getByTestId('mobile-app-bar')).toHaveTextContent(/^프로필$/);

    moveTo('/posts/1');

    expect(screen.getByTestId('mobile-app-bar')).toHaveTextContent(/^$/);
  });

  it('"내 프로필 메뉴"를 누르면 시트가 열리고, 연 채 화면을 옮기면 시트만 닫힌다', async () => {
    setLogin({ data: ME, isFetched: true, isPending: false });
    const { moveTo } = renderAppBar('/posts');
    fireEvent.click(screen.getByRole('button', { name: '내 프로필 메뉴' }));
    const drawer = await screen.findByRole('dialog', { name: '내 프로필 메뉴' });

    moveTo('/search');

    await waitFor(() => expect(drawer).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: '내 프로필 메뉴' })).toBeInTheDocument();
  });

  it('시트에서 연 "언어" 창은 화면을 옮겨도 열려 있다', async () => {
    setLogin({ data: ME, isFetched: true, isPending: false });
    const { moveTo } = renderAppBar('/posts');
    fireEvent.click(screen.getByRole('button', { name: '내 프로필 메뉴' }));
    const drawer = await screen.findByRole('dialog', { name: '내 프로필 메뉴' });
    fireEvent.click(within(drawer).getByRole('button', { name: '언어' }));
    await waitFor(() => expect(drawer).not.toBeInTheDocument());

    moveTo('/search');

    expect(screen.getByRole('dialog', { name: '언어' })).toBeInTheDocument();
  });
});
