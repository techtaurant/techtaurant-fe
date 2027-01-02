import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';

import { startGoogleLogin } from '@/entities/user';
import { UserFollowButton } from '@/features/user-follow/ui/user-follow-button';

jest.mock('@/entities/user/api/use-get-me', () => ({ useGetMe: () => ({ data: undefined, isPending: false }) }));
jest.mock('@/entities/user/lib/start-google-login', () => ({ startGoogleLogin: jest.fn() }));

describe('로그인하지 않은 사람의 팔로우 버튼', () => {
  const originalFetch = global.fetch;
  const fetchMock = jest.fn();

  beforeEach(() => {
    global.fetch = fetchMock;
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('"팔로우"를 누르면 팔로우 요청 없이 로그인이 한 번 시작된다', () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <UserFollowButton userId="author-id" />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: '팔로우' }));

    expect(startGoogleLogin).toHaveBeenCalledTimes(1);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
