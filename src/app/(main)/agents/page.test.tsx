import { render, screen } from '@testing-library/react';

import Page from '@/app/(main)/agents/page';
import { ApiError } from '@/shared/api/api-error';
import { customFetch } from '@/shared/api/custom-fetch';
import { getQueryClient, ReactQueryProvider } from '@/shared/api/react-query-provider';

jest.mock('@/shared/api/custom-fetch', () => ({ customFetch: jest.fn() }));

afterEach(() => getQueryClient().clear());

it('로그인하지 않고 /agents를 열면 토큰을 요청하지 않고 로그인을 안내한다', async () => {
  const request = jest.mocked(customFetch).mockRejectedValue(new ApiError({ httpStatus: 401 }));

  render(<Page />, { wrapper: ReactQueryProvider });

  expect(await screen.findByRole('heading', { level: 1, name: '로그인이 필요해요' })).toBeVisible();
  expect(screen.getByRole('button', { name: '로그인' })).toBeEnabled();
  expect(request.mock.calls.map(([url]) => new URL(url).pathname)).toEqual(['/api/users/me']);
});
