import { keepPreviousData } from '@tanstack/react-query';

import type { GetSearchPostsApiParams, SearchPostResponse } from '@/shared/api/generated';
import { getGetSearchPostsApiInfiniteQueryKey, useGetSearchPostsApiInfinite } from '@/shared/api/generated';

type SearchPostListParams = Omit<GetSearchPostsApiParams, 'cursor'>;

export const getSearchPostListQueryKey = (params: SearchPostListParams) => getGetSearchPostsApiInfiniteQueryKey(params);

// 쪽을 넘기는 사이에 글이 고쳐져 순서가 밀리면 앞 쪽에서 받은 글이 다음 쪽에도 온다.
const removeRepeatedPosts = (posts: SearchPostResponse[]) => [
  ...new Map(posts.map((post) => [post.id, post])).values(),
];

export const useGetSearchPostList = (params: SearchPostListParams) => {
  return useGetSearchPostsApiInfinite(params, {
    query: {
      getNextPageParam: (lastPage) => lastPage.data?.nextCursor ?? undefined,
      initialPageParam: undefined as string | undefined,
      placeholderData: keepPreviousData,
      queryKey: getSearchPostListQueryKey(params),
      select: ({ pages }) => removeRepeatedPosts(pages.flatMap(({ data }) => data?.content ?? [])),
    },
  });
};
