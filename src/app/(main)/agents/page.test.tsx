import { render, screen } from '@testing-library/react';

import Page from '@/app/(main)/agents/page';
import { ApiError } from '@/shared/api/api-error';
import { customFetch } from '@/shared/api/custom-fetch';
import { getQueryClient, ReactQueryProvider } from '@/shared/api/react-query-provider';

jest.mock('@/shared/api/custom-fetch', () => ({ customFetch: jest.fn() }));

afterEach(() => {
  getQueryClient().clear();
  jest.mocked(customFetch).mockReset();
});

it('로그인하지 않고 /agents를 열면 토큰을 요청하지 않고 로그인을 안내한다', async () => {
  const request = jest.mocked(customFetch).mockRejectedValue(new ApiError({ httpStatus: 401 }));

  render(<Page />, { wrapper: ReactQueryProvider });

  expect(await screen.findByRole('heading', { level: 1, name: '로그인이 필요해요' })).toBeVisible();
  expect(screen.getByRole('button', { name: '로그인' })).toBeEnabled();
  expect(request.mock.calls.map(([url]) => new URL(url).pathname)).toEqual(['/api/users/me']);
});

it('내 정보를 불러온 뒤 토큰 조회 중 로그인이 만료되면 로그인을 안내하고 1단계 제목은 하나만 보인다', async () => {
  const request = jest.mocked(customFetch).mockImplementation(async (url) => {
    if (url.endsWith('/api/users/me')) return { data: { id: 'me', name: '김하나' } };
    if (url.endsWith('/api/agent-tokens')) throw new ApiError({ httpStatus: 401 });
    throw new Error(url);
  });

  render(<Page />, { wrapper: ReactQueryProvider });

  expect(await screen.findByText('로그인이 필요해요')).toBeVisible();
  expect(request.mock.calls.map(([url]) => new URL(url).pathname)).toContain('/api/agent-tokens');
  expect(screen.getByRole('button', { name: '로그인' })).toBeEnabled();
  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
});
