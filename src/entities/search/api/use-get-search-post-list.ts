import { keepPreviousData } from '@tanstack/react-query';

import { removeRepeated } from '@/entities/search/lib/remove-repeated';
import type { GetSearchPostsApiParams } from '@/shared/api/generated';
import { getGetSearchPostsApiInfiniteQueryKey, useGetSearchPostsApiInfinite } from '@/shared/api/generated';

type SearchPostListParams = Omit<GetSearchPostsApiParams, 'cursor'>;

export const getSearchPostListQueryKey = (params: SearchPostListParams) => getGetSearchPostsApiInfiniteQueryKey(params);

type Options = { params: SearchPostListParams; enabled?: boolean; viewerId?: string | null };

export const useGetSearchPostList = (input: SearchPostListParams | Options) => {
  const { params, enabled = true, viewerId } = 'params' in input ? input : { params: input };
  const key = getSearchPostListQueryKey(params);
  return useGetSearchPostsApiInfinite(params, {
    query: {
      getNextPageParam: (lastPage) => lastPage.data?.nextCursor ?? undefined,
      initialPageParam: undefined as string | undefined,
      enabled: enabled && viewerId !== null,
      queryKey: viewerId === undefined ? key : [...key, viewerId],
      placeholderData:
        viewerId === undefined
          ? keepPreviousData
          : (previous, query) => (query?.queryKey.at(-1) === viewerId ? previous : undefined),
      ...('params' in input && { staleTime: 0 }),
      select: ({ pages }) =>
        removeRepeated(
          pages.flatMap(({ data }) => data?.content ?? []),
          ({ id }) => id,
        ),
    },
  });
};
