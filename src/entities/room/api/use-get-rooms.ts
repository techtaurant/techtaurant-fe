import type { QueryClient } from '@tanstack/react-query';
import { keepPreviousData } from '@tanstack/react-query';

import type { CustomFetchInit } from '@/shared/api/custom-fetch';
import {
  getGetRoomsApiInfiniteQueryKey,
  type GetRoomsApiParams,
  prefetchGetRoomsApiInfiniteQuery,
  useGetRoomsApiInfinite,
} from '@/shared/api/generated';

type RoomListParams = Pick<GetRoomsApiParams, 'keyword' | 'size'>;

type QueryParams = {
  enabled?: boolean;
  params?: RoomListParams;
};

type PrefetchParams = {
  params?: RoomListParams;
  options?: CustomFetchInit;
};

export const getRoomListQueryKey = (params?: RoomListParams) => {
  return getGetRoomsApiInfiniteQueryKey(params);
};

export const useGetRooms = ({ enabled = true, params }: QueryParams) => {
  return useGetRoomsApiInfinite(params, {
    query: {
      enabled,
      getNextPageParam: (lastPage) => lastPage.data?.nextCursor ?? undefined,
      initialPageParam: undefined as string | undefined,
      placeholderData: keepPreviousData,
      queryKey: getRoomListQueryKey(params),
      select: (data) => data.pages.flatMap(({ data }) => data?.content ?? []),
    },
  });
};

export const prefetchGetRooms = (queryClient: QueryClient, { options, params }: PrefetchParams) => {
  return prefetchGetRoomsApiInfiniteQuery(queryClient, params, {
    request: options,
    query: {
      getNextPageParam: (lastPage) => lastPage.data?.nextCursor ?? undefined,
      initialPageParam: undefined as string | undefined,
      queryKey: getRoomListQueryKey(params),
    },
  });
};
