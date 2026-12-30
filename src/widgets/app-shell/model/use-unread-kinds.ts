import { useQueryClient } from '@tanstack/react-query';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

import { getMyUnreadNotificationCountQueryKey, useGetMyUnreadNotificationCount } from '@/entities/notification';
import { getMyOrganizationFollowsQueryKey } from '@/entities/organization';
import { getMyRoomsQueryKey, useGetMyRooms } from '@/entities/room';
import { useGetMe } from '@/entities/user';
import { ApiError } from '@/shared/api/api-error';

// 조직 로고의 서명 주소가 15분 뒤 만료되므로 5분의 여유를 둔다.
const ORGANIZATION_FOLLOWS_MAX_AGE_MS = 10 * 60 * 1000;

export const useUnreadKinds = () => {
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const { data: me, error } = useGetMe();
  const userId = error instanceof ApiError && error.httpStatus === 401 ? undefined : me?.id;
  const [ownerId, setOwnerId] = useState<string>();
  const enabled = !!userId && ownerId === userId;
  const rooms = useGetMyRooms({ enabled });
  const { data: unreadNotificationCount = 0 } = useGetMyUnreadNotificationCount({ enabled: !!me });

  // 계정이 바뀌면 앞 계정의 요청과 응답을 비운 다음 같은 키로 조회한다.
  useEffect(() => {
    let current = true;
    void Promise.all([
      queryClient.resetQueries({ queryKey: getMyRoomsQueryKey() }),
      queryClient.resetQueries({ queryKey: getMyOrganizationFollowsQueryKey() }),
    ]).then(() => {
      if (current) setOwnerId(userId);
    });
    return () => {
      current = false;
    };
  }, [userId, queryClient]);

  // 셸은 화면을 옮겨도 남으므로 직접 다시 읽는다. 이미 읽는 중이면 그 응답을 함께 쓴다.
  useEffect(() => {
    void queryClient.refetchQueries({ queryKey: getMyRoomsQueryKey(), type: 'active' }, { cancelRefetch: false });
    void queryClient.refetchQueries(
      {
        queryKey: getMyOrganizationFollowsQueryKey(),
        type: 'active',
        predicate: ({ state }) =>
          state.isInvalidated ||
          state.status === 'error' ||
          Date.now() - state.dataUpdatedAt > ORGANIZATION_FOLLOWS_MAX_AGE_MS,
      },
      { cancelRefetch: false },
    );
    queryClient.refetchQueries(
      { queryKey: getMyUnreadNotificationCountQueryKey(), type: 'active', stale: true },
      { cancelRefetch: false },
    );
  }, [pathname, queryClient]);

  const isLibraryReady = enabled && rooms.error?.httpStatus !== 401;
  const hidden = !isLibraryReady || (rooms.isError && !rooms.data);
  const joinedRooms = hidden ? null : rooms.data;
  const unreadKinds = {
    activity: unreadNotificationCount > 0,
    rooms: !!joinedRooms?.some((room) => room.unreadCount > 0),
  };
  return { unreadKinds, joinedRooms, isLibraryReady };
};
