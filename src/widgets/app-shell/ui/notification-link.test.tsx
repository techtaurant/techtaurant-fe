import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';

import { getGetMyUnreadNotificationCountApiQueryKey } from '@/shared/api/generated';
import { Header } from '@/widgets/app-shell/ui/header';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
  usePathname: () => '/posts',
  useSearchParams: () => new URLSearchParams(),
}));
jest.mock('@/entities/user/api/use-get-me', () => ({
  useGetMe: () => ({
    data: { id: 'my-id', name: '압록희', email: 'me@example.com', profileImageUrl: '' },
    isFetched: true,
    isPending: false,
  }),
}));

describe('로그인한 사람의 헤더 알림', () => {
  it('안 읽은 알림이 120개면 "99+"가 보이고, 누르면 활동 화면으로 가는 링크다', () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    queryClient.setQueryData(getGetMyUnreadNotificationCountApiQueryKey(), { data: { unreadCount: 120 } });

    render(
      <QueryClientProvider client={queryClient}>
        <Header />
      </QueryClientProvider>,
    );

    const notificationLink = screen.getByRole('link', { name: '알림' });
    expect(notificationLink).toHaveAttribute('href', '/activity');
    expect(notificationLink).toHaveTextContent('99+');
  });
});
