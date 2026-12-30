import { keepPreviousData } from '@tanstack/react-query';

import { removeRepeated } from '@/entities/search/lib/remove-repeated';
import type { GetSearchPostsApiParams } from '@/shared/api/generated';
import { getGetSearchPostsApiInfiniteQueryKey, useGetSearchPostsApiInfinite } from '@/shared/api/generated';

type SearchPostListParams = Omit<GetSearchPostsApiParams, 'cursor'>;

export const getSearchPostListQueryKey = (params: SearchPostListParams) => getGetSearchPostsApiInfiniteQueryKey(params);

export const useGetSearchPostList = (params: SearchPostListParams) => {
  return useGetSearchPostsApiInfinite(params, {
    query: {
      getNextPageParam: (lastPage) => lastPage.data?.nextCursor ?? undefined,
      initialPageParam: undefined as string | undefined,
      placeholderData: keepPreviousData,
      queryKey: getSearchPostListQueryKey(params),
      select: ({ pages }) =>
        removeRepeated(
          pages.flatMap(({ data }) => data?.content ?? []),
          ({ id }) => id,
        ),
    },
  });
};
