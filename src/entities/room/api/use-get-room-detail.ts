import type { QueryClient } from '@tanstack/react-query';

import type { ApiError } from '@/shared/api/api-error';
import type { CustomFetchInit } from '@/shared/api/custom-fetch';
import { getGetRoomApiQueryKey, getRoomApi, type RoomResponse, useGetRoomApi } from '@/shared/api/generated';
import { prefetchDetailQuery } from '@/shared/api/prefetch-detail-query';

type Params = {
  roomId: string;
  options?: CustomFetchInit;
};

export const getRoomDetailQueryKey = (roomId: string) => {
  return getGetRoomApiQueryKey(roomId);
};

export const useGetRoomDetail = (roomId: string) => {
  return useGetRoomApi<RoomResponse | undefined, ApiError>(roomId, {
    query: {
      queryKey: getRoomDetailQueryKey(roomId),
      select: (response) => response.data,
    },
  });
};

export const fetchRoomDetail = (queryClient: QueryClient, { roomId, options }: Params) => {
  return prefetchDetailQuery(queryClient, {
    queryKey: getRoomDetailQueryKey(roomId),
    queryFn: () => getRoomApi(roomId, options),
  });
};
