import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';

import { getMeQueryKey, getUserProfileQueryKey } from '@/entities/user';
import { createUserProfile } from '@/entities/user/testing/create-user-profile';
import { usePublishAction } from '@/views/post-write/model/use-publish-action';

const mockPush = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
  usePathname: () => '/write',
  useSearchParams: () => new URLSearchParams(),
}));

const originalFetch = global.fetch;

describe('글 발행', () => {
  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('발행하면 글 수가 바뀌므로 내 프로필도 다시 읽게 한다', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    queryClient.setQueryData(getMeQueryKey(), { data: { id: 'my-id' } });
    queryClient.setQueryData(getUserProfileQueryKey('my-id'), { data: createUserProfile() });
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ data: { id: 'p1' } }),
    });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => usePublishAction(), { wrapper });

    const draft = { categoryPath: '', content: '본문', tags: ['태그'], thumbnailAttachmentId: '', title: '제목' };
    act(() => result.current.publish(draft, 'PUBLISHED'));

    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/posts/p1'));
    expect(queryClient.getQueryState(getUserProfileQueryKey('my-id'))?.isInvalidated).toBe(true);
  });
});
