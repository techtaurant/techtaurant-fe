import type { InfiniteData, QueryClient } from '@tanstack/react-query';

import { postListQueryFilters, refreshCachedPostLists } from '@/shared/api/refresh-cached-lists';

type CachedPost = { id: string };
type CachedPostGroup = { totalCount: number; content: CachedPost[] };
type CachedSearchSummary = { data?: { posts: CachedPostGroup } };
type CachedSeriesDetail = { posts: CachedPost[]; postRanks: { postId: string }[] };
type CachedSeries = { data?: CachedSeriesDetail };
type CachedPostList =
  | InfiniteData<{ data?: { content: CachedPost[] } }>
  | CachedSearchSummary
  | CachedSeries
  | CachedPost[];

// 다시 읽기만 시키면 목록으로 돌아갔을 때 지운 글이 잠깐 보인다. 저장된 목록에서 먼저 뺀 뒤 다시 읽는다.
export const removeCachedPost = async (queryClient: QueryClient, postId: string) => {
  const removePost = (posts: CachedPost[]) => posts.filter((post) => post.id !== postId);
  // 묶음은 앞의 몇 개만 담는다. 담긴 글을 지운 때만 센 수를 줄인다.
  const removeFromGroup = ({ totalCount, content }: CachedPostGroup) => {
    const remainingPosts = removePost(content);
    return { totalCount: totalCount - (content.length - remainingPosts.length), content: remainingPosts };
  };
  // 시리즈의 postRanks는 posts와 같은 순서라 같은 글을 함께 뺀다.
  const removeEpisode = (series: CachedSeriesDetail) => {
    const postRanks = series.postRanks.filter((postRank) => postRank.postId !== postId);
    return { ...series, posts: removePost(series.posts), postRanks };
  };

  // 처음 읽는 중인 목록은 무효화해도 이미 나간 요청을 기다려 지운 글을 받는다. 먼저 취소해 새로 읽게 한다.
  await queryClient.cancelQueries(postListQueryFilters);
  queryClient
    .getQueryCache()
    .findAll(postListQueryFilters)
    .forEach(({ queryKey, state }) => {
      queryClient.setQueryData<CachedPostList>(
        queryKey,
        (cached) => {
          if (!cached) return cached;
          if (Array.isArray(cached)) return removePost(cached);
          if (!('pages' in cached)) {
            const { data } = cached;
            if (!data?.posts) return cached;
            // 시리즈 상세와 전체 탭의 묶음은 모두 data.posts를 담고, 시리즈 상세에만 postRanks가 있다.
            if ('postRanks' in data) return { ...cached, data: removeEpisode(data) };
            return { ...cached, data: { ...data, posts: removeFromGroup(data.posts) } };
          }

          const pages = cached.pages.map((page) => {
            return { ...page, data: page.data && { ...page.data, content: removePost(page.data.content) } };
          });
          return { ...cached, pages };
        },
        // HydrationBoundary는 더 늦게 받은 쪽을 남긴다. 때를 앞당기면 브라우저에 남은 옛 서버 응답이 다시 들어온다.
        { updatedAt: Math.max(Date.now(), state.dataUpdatedAt) },
      );
    });
  await refreshCachedPostLists(queryClient);
};
