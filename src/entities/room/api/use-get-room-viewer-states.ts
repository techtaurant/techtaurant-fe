import { getGetRoomViewerStatesApiQueryKey, useGetRoomViewerStatesApi } from '@/shared/api/generated';

type Params = {
  enabled?: boolean;
  // BE는 한 번에 방 100개까지 받는다.
  roomIds: string[];
};

export const getRoomViewerStatesQueryKey = (roomIds: string[]) => {
  return getGetRoomViewerStatesApiQueryKey({ roomIds });
};

// 로그인한 사람의 상태라 로그인했을 때만 켠다.
export const useGetRoomViewerStates = ({ enabled = true, roomIds }: Params) => {
  return useGetRoomViewerStatesApi(
    { roomIds },
    {
      query: {
        enabled,
        queryKey: getRoomViewerStatesQueryKey(roomIds),
        select: (response) => response.data,
      },
    },
  );
};
