import type { QueryClient } from '@tanstack/react-query';

import { getCommentsQueryKey } from '@/entities/comment';
import { refreshCachedMessages } from '@/entities/message';
import { refreshCachedNotifications } from '@/entities/notification';
import { refreshMyRooms } from '@/entities/room';
import {
  getMyBannedUsersQueryKey,
  getUserFollowCountsQueryKey,
  getUserFollowersQueryKey,
  getUserFollowingsQueryKey,
  getUserProfileQueryKey,
} from '@/entities/user';
import type { ApiResponseUserProfileResponse } from '@/shared/api/generated';
import { refreshCachedBlockFilteredLists } from '@/shared/api/refresh-cached-lists';

type Params = {
  userId: string;
  myUserId?: string;
  isBanned: boolean;
};

// 차단과 차단 해제는 같은 조회를 바꾼다. 차단하면 서버가 서로의 팔로우도 함께 풀어 두 사람의 수와 목록이 바뀐다.
export const applyUserBlockState = async (queryClient: QueryClient, { userId, myUserId, isBanned }: Params) => {
  const profileQueryKey = getUserProfileQueryKey(userId);

  // 프로필을 다시 읽지 못하거나 늦게 읽어도 앞 상태의 화면이 남지 않게, 이미 아는 결과를 먼저 넣는다.
  await queryClient.cancelQueries({ queryKey: profileQueryKey });
  queryClient.setQueryData<ApiResponseUserProfileResponse>(
    profileQueryKey,
    (cached) => cached?.data && { ...cached, data: { ...cached.data, isBanned } },
  );

  const outdatedQueryKeys = [
    getMyBannedUsersQueryKey(),
    getCommentsQueryKey(),
    ...[userId, ...(myUserId ? [myUserId] : [])].flatMap((changedUserId) => [
      getUserProfileQueryKey(changedUserId),
      getUserFollowersQueryKey(changedUserId),
      getUserFollowingsQueryKey(changedUserId),
      getUserFollowCountsQueryKey(changedUserId),
    ]),
  ];
  // 메시지와 글이 많으면 다시 읽기가 오래 걸린다. 결과를 알리는 일이 이를 기다리지 않게 한다.
  refreshCachedNotifications(queryClient);
  void refreshCachedMessages(queryClient, isBanned ? userId : undefined);
  void refreshMyRooms(queryClient);
  void refreshCachedBlockFilteredLists(queryClient);
  outdatedQueryKeys.forEach((queryKey) => void queryClient.invalidateQueries({ queryKey }));
};
