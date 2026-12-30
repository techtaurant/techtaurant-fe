import type { InfiniteData, QueryClient } from '@tanstack/react-query';

import { getPostListQueryKey } from '@/entities/post-list/api/use-get-post-list';
import type { getPostsApi, PostListItemResponse } from '@/shared/api/generated';

type CachedPostList = InfiniteData<Awaited<ReturnType<typeof getPostsApi>>> | PostListItemResponse[];

// 다시 읽기만 시키면 목록으로 돌아갔을 때 지운 글이 잠깐 보인다. 저장된 목록에서 먼저 뺀 뒤 다시 읽는다.
export const removeCachedPost = async (queryClient: QueryClient, postId: string) => {
  const postListFilters = { queryKey: getPostListQueryKey() };
  const removePost = (posts: PostListItemResponse[]) => posts.filter((post) => post.id !== postId);

  // 처음 읽는 중인 목록은 무효화해도 이미 나간 요청을 기다려 지운 글을 받는다. 먼저 취소해 새로 읽게 한다.
  await queryClient.cancelQueries(postListFilters);
  queryClient
    .getQueryCache()
    .findAll(postListFilters)
    .forEach(({ queryKey, state }) => {
      queryClient.setQueryData<CachedPostList>(
        queryKey,
        (cached) => {
          if (!cached || Array.isArray(cached)) return cached && removePost(cached);

          const pages = cached.pages.map((page) => {
            return { ...page, data: page.data && { ...page.data, content: removePost(page.data.content) } };
          });
          return { ...cached, pages };
        },
        // HydrationBoundary는 더 늦게 받은 쪽을 남긴다. 때를 앞당기면 브라우저에 남은 옛 서버 응답이 다시 들어온다.
        { updatedAt: Math.max(Date.now(), state.dataUpdatedAt) },
      );
    });
  await queryClient.invalidateQueries(postListFilters);
};
