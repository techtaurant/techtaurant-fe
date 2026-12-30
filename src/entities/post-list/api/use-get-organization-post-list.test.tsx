import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';

import { useGetOrganizationPostList } from '@/entities/post-list/api/use-get-organization-post-list';
import { removeCachedPost } from '@/entities/post-list/lib/remove-cached-post';
import { createPostListItem } from '@/entities/post-list/testing/create-post-list-item';

const originalFetch = global.fetch;

const respondWithPosts = (postIds: string[]) => {
  const content = postIds.map((id) => createPostListItem({ id }));
  return {
    ok: true,
    status: 200,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ data: { content, nextCursor: null, hasNext: false, size: 20 } }),
  } as unknown as Response;
};

describe('조직 글 목록에서 지운 글 빼기', () => {
  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('서버에서 받아 둔 목록에서, 다시 읽은 응답이 오기 전에 지운 글만 빠진다', async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce(respondWithPosts(['deleted-id', 'other-id']))
      .mockReturnValue(new Promise(() => {}));
    const queryClient = new QueryClient();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
    const { result, unmount } = renderHook(() => useGetOrganizationPostList('organization-id'), { wrapper });
    await waitFor(() => expect(result.current.data).toHaveLength(2));

    void removeCachedPost(queryClient, 'deleted-id');

    await waitFor(() => expect(result.current.data?.map((post) => post.id)).toEqual(['other-id']));
    unmount();
    queryClient.clear();
  });
});
