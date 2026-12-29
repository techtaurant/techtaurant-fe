import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';

import { getUserProfileQueryKey } from '@/entities/user';
import { createUserProfile } from '@/entities/user/testing/create-user-profile';
import { useUpdateProfile } from '@/features/setting/model/use-update-profile';

describe('프로필 저장', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('이름을 저장하면 머리의 이름이 바뀌도록 내 프로필을 다시 읽게 한다', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ status: 200, data: { id: 'my-id' }, message: '' }),
    });
    const queryClient = new QueryClient();
    queryClient.setQueryData(getUserProfileQueryKey('my-id'), { data: createUserProfile({ id: 'my-id' }) });
    const { result } = renderHook(() => useUpdateProfile(), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
      ),
    });

    await act(async () => {
      await result.current.mutateAsync({ name: '새 이름', imageFile: null });
    });

    expect(queryClient.getQueryState(getUserProfileQueryKey('my-id'))?.isInvalidated).toBe(true);
  });
});
