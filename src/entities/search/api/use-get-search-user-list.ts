import { keepPreviousData } from '@tanstack/react-query';

import { removeRepeated } from '@/entities/search/lib/remove-repeated';
import type { GetSearchUsersApiParams } from '@/shared/api/generated';
import { getGetSearchUsersApiInfiniteQueryKey, useGetSearchUsersApiInfinite } from '@/shared/api/generated';

type SearchUserListParams = Omit<GetSearchUsersApiParams, 'cursor'>;

export const getSearchUserListQueryKey = (params: SearchUserListParams) => getGetSearchUsersApiInfiniteQueryKey(params);

export const useGetSearchUserList = (params: SearchUserListParams) => {
  return useGetSearchUsersApiInfinite(params, {
    query: {
      getNextPageParam: (lastPage) => lastPage.data?.nextCursor ?? undefined,
      initialPageParam: undefined as string | undefined,
      placeholderData: keepPreviousData,
      queryKey: getSearchUserListQueryKey(params),
      select: ({ pages }) =>
        removeRepeated(
          pages.flatMap(({ data }) => data?.content ?? []),
          ({ user }) => user.id,
        ),
    },
  });
};
