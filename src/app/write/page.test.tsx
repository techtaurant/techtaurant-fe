import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';

import Page from '@/app/write/page';
import { startGoogleLogin } from '@/entities/user';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/write',
  useSearchParams: () => new URLSearchParams(),
}));
jest.mock('@/entities/user/api/use-get-me', () => ({
  useGetMe: () => ({ data: undefined, isFetched: true, isPending: false }),
}));
jest.mock('@/entities/user/lib/start-google-login', () => ({ startGoogleLogin: jest.fn() }));

describe('로그인하지 않은 사람의 /write 페이지', () => {
  it('로그인 안내를 보이고, "로그인"을 눌러야 로그인이 시작된다', () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <Page />
      </QueryClientProvider>,
    );

    expect(startGoogleLogin).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { level: 1, name: '로그인이 필요해요' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '로그인' }));

    expect(startGoogleLogin).toHaveBeenCalledTimes(1);
  });
});
