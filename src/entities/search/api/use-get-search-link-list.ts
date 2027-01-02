import { keepPreviousData } from '@tanstack/react-query';

import { removeRepeated } from '@/entities/search/lib/remove-repeated';
import { useGetSearchLinksApiInfinite } from '@/shared/api/generated';

type Params = { enabled?: boolean; params: { keyword: string; size: number } };

export function useGetSearchLinkList({ enabled = true, params }: Params) {
  return useGetSearchLinksApiInfinite(params, {
    query: {
      enabled,
      staleTime: 0,
      getNextPageParam: (lastPage) => lastPage.data?.nextCursor ?? undefined,
      initialPageParam: undefined as string | undefined,
      placeholderData: keepPreviousData,
      select: ({ pages }) =>
        removeRepeated(
          pages.flatMap(({ data }) => data?.content ?? []),
          ({ id }) => id,
        ),
    },
  });
}
