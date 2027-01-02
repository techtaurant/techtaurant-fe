import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';

import Page from '@/app/(main)/write/drafts/page';

jest.mock('next/navigation', () => ({ useRouter: () => ({ back: jest.fn(), push: jest.fn() }) }));
jest.mock('@/entities/user/api/use-get-me', () => ({
  useGetMe: () => ({ data: undefined, isFetched: true, isPending: false }),
}));

describe('로그인하지 않은 사람의 /write/drafts 페이지', () => {
  const originalFetch = global.fetch;
  const fetchMock = jest.fn();

  beforeEach(() => {
    global.fetch = fetchMock.mockRejectedValue(new Error('API Error: 401'));
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('임시 저장 목록을 요청하지 않고 로그인 안내와 "로그인" 버튼을 보인다', async () => {
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <Page />
      </QueryClientProvider>,
    );

    expect(await screen.findByRole('heading', { level: 1, name: '로그인이 필요해요' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '로그인' })).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
