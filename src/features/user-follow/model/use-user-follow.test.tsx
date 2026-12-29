import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';

import { getMeQueryKey, getUserFollowingsQueryKey, getUserProfileQueryKey } from '@/entities/user';
import { createUserProfile } from '@/entities/user/testing/create-user-profile';
import { useUserFollow } from '@/features/user-follow/model/use-user-follow';

describe('팔로우', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('팔로우하면 머리의 팔로워 수가 바뀌도록 그 사람의 프로필을 다시 읽게 한다', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ status: 200, data: null, message: '' }),
    });
    const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    queryClient.setQueryData(getMeQueryKey(), { data: { id: 'my-id' } });
    queryClient.setQueryData(getUserFollowingsQueryKey('my-id'), { data: [] });
    queryClient.setQueryData(getUserProfileQueryKey('author-id'), { data: createUserProfile({ id: 'author-id' }) });
    const onSuccess = jest.fn();
    const { result } = renderHook(() => useUserFollow({ userId: 'author-id', onSuccess }), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
      ),
    });

    act(() => result.current.toggleFollow());

    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith(true));
    expect(queryClient.getQueryState(getUserProfileQueryKey('author-id'))?.isInvalidated).toBe(true);
  });
});
