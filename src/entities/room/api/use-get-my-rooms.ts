import type { QueryClient } from '@tanstack/react-query';

import type { ApiError } from '@/shared/api/api-error';
import { getGetMyRoomsApiQueryKey, type JoinedRoomResponse, useGetMyRoomsApi } from '@/shared/api/generated';

type Params = { enabled?: boolean };

export const getMyRoomsQueryKey = () => getGetMyRoomsApiQueryKey();

export const useGetMyRooms = ({ enabled = true }: Params = {}) =>
  useGetMyRoomsApi<JoinedRoomResponse[], ApiError>({
    query: {
      enabled,
      queryKey: getMyRoomsQueryKey(),
      staleTime: 0,
      select: (response) => response.data ?? [],
    },
  });

// 첫 조회가 끝나기 전에는 무효화만 하면 변경 전 요청의 응답을 그대로 받는다.
export const refreshMyRooms = async (queryClient: QueryClient) => {
  const queryKey = getMyRoomsQueryKey();
  await queryClient.cancelQueries({ queryKey });
  await queryClient.invalidateQueries({ queryKey });
};
