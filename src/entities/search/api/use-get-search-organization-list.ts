import { keepPreviousData } from '@tanstack/react-query';

import { removeRepeated } from '@/entities/search/lib/remove-repeated';
import type { GetSearchOrganizationsApiParams } from '@/shared/api/generated';
import {
  getGetSearchOrganizationsApiInfiniteQueryKey,
  useGetSearchOrganizationsApiInfinite,
} from '@/shared/api/generated';

type SearchOrganizationListParams = Omit<GetSearchOrganizationsApiParams, 'cursor'>;

export const getSearchOrganizationListQueryKey = (params: SearchOrganizationListParams) =>
  getGetSearchOrganizationsApiInfiniteQueryKey(params);

export const useGetSearchOrganizationList = (params: SearchOrganizationListParams) => {
  return useGetSearchOrganizationsApiInfinite(params, {
    query: {
      getNextPageParam: (lastPage) => lastPage.data?.nextCursor ?? undefined,
      initialPageParam: undefined as string | undefined,
      placeholderData: keepPreviousData,
      queryKey: getSearchOrganizationListQueryKey(params),
      select: ({ pages }) =>
        removeRepeated(
          pages.flatMap(({ data }) => data?.content ?? []),
          ({ id }) => id,
        ),
    },
  });
};
