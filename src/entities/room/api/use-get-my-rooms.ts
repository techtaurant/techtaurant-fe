import type { ApiError } from '@/shared/api/api-error';
import { getGetMyRoomsApiQueryKey, type JoinedRoomResponse, useGetMyRoomsApi } from '@/shared/api/generated';

type Params = { enabled?: boolean };

export const getMyRoomsQueryKey = () => getGetMyRoomsApiQueryKey();

export const useGetMyRooms = ({ enabled = true }: Params = {}) =>
  useGetMyRoomsApi<JoinedRoomResponse[], ApiError>({
    query: { enabled, staleTime: 0, select: (response) => response.data ?? [] },
  });
