import type { QueryClient } from '@tanstack/react-query';

import { getMyRoomsQueryKey } from '@/entities/room/api/use-get-my-rooms';
import type { ApiResponseListJoinedRoomResponse } from '@/shared/api/generated';
import { refetchWithNewRequest } from '@/shared/api/refetch-with-new-request';

export const setRoomUnreadCount = (queryClient: QueryClient, roomId: string, unreadCount: number) => {
  const queryKey = getMyRoomsQueryKey();
  const state = queryClient.getQueryState<ApiResponseListJoinedRoomResponse>(queryKey);
  const response = state?.data;

  // 조회 중에 수를 바꾸면 늦게 도착한 응답이 옛 수로 덮는다.
  if (state?.fetchStatus === 'fetching' || !response?.data?.some((room) => room.id === roomId)) {
    void refetchWithNewRequest(queryClient, queryKey);
    return;
  }

  queryClient.setQueryData(queryKey, {
    ...response,
    data: response.data.map((room) => (room.id === roomId ? { ...room, unreadCount } : room)),
  });
};
