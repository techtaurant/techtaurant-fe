import { render, screen } from '@testing-library/react';

import { useGetMe } from '@/entities/user';
import { LoginRequired } from '@/features/auth/ui/login-required';
import { ApiError } from '@/shared/api/api-error';

jest.mock('@/entities/user/api/use-get-me', () => ({ useGetMe: jest.fn() }));

const setLoggedOutVisitor = (loginCheck: { isFetched: boolean; isPending: boolean }) => {
  jest.mocked(useGetMe).mockReturnValue({ data: undefined, ...loginCheck } as ReturnType<typeof useGetMe>);
};

describe('로그인해야 보는 화면', () => {
  it('로그인했는지 처음 확인하는 동안에는 안내나 화면 대신 뼈대를 보인다', () => {
    setLoggedOutVisitor({ isFetched: false, isPending: true });
    render(<LoginRequired>내 글 목록</LoginRequired>);

    expect(screen.getByRole('status')).toHaveTextContent('로그인 상태를 확인하는 중입니다.');
    expect(screen.queryByText('로그인이 필요해요')).not.toBeInTheDocument();
    expect(screen.queryByText('내 글 목록')).not.toBeInTheDocument();
  });

  it('내 정보가 남아 있으면 로그인 만료 뒤에도 쓰던 글을 숨기지 않는다', () => {
    jest.mocked(useGetMe).mockReturnValue({
      data: { id: 'me' },
      isFetched: true,
      error: new ApiError({ httpStatus: 401 }),
    } as unknown as ReturnType<typeof useGetMe>);

    render(<LoginRequired>쓰던 글</LoginRequired>);

    expect(screen.getByText('쓰던 글')).toBeVisible();
    expect(screen.queryByRole('button', { name: '로그인' })).toBeNull();
  });

  it('안내를 보는 동안 로그인 상태를 다시 조회해도 안내가 그대로 있다', () => {
    setLoggedOutVisitor({ isFetched: true, isPending: false });
    const { rerender } = render(<LoginRequired>내 글 목록</LoginRequired>);
    expect(screen.getByRole('heading', { level: 1, name: '로그인이 필요해요' })).toBeInTheDocument();

    // 로그인하지 않은 사람은 보관된 내 정보가 없어, 다시 조회할 때마다 isPending이 된다.
    setLoggedOutVisitor({ isFetched: true, isPending: true });
    rerender(<LoginRequired>내 글 목록</LoginRequired>);

    expect(screen.getByRole('heading', { level: 1, name: '로그인이 필요해요' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '로그인' })).toBeInTheDocument();
  });
});
