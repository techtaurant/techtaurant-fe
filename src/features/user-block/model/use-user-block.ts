'use client';

import { useQueryClient } from '@tanstack/react-query';

import { getCommentsQueryKey } from '@/entities/comment';
import { refreshCachedMessages } from '@/entities/message';
import { getPostListQueryKey } from '@/entities/post-list';
import {
  getMyBannedUsersQueryKey,
  getUserFollowCountsQueryKey,
  getUserFollowingsQueryKey,
  useBanUser,
  useGetMe,
} from '@/entities/user';

type Params = {
  userId: string;
  onSuccess: () => void;
  onError: () => void;
};

export const useUserBlock = ({ userId, onSuccess, onError }: Params) => {
  const queryClient = useQueryClient();
  const { data: me } = useGetMe();
  const mutation = useBanUser({
    mutation: {
      onSuccess: async () => {
        // 메시지가 많으면 다시 읽기가 오래 걸린다. 차단 알림과 창 닫기가 이를 기다리지 않게 한다.
        void refreshCachedMessages(queryClient, userId);
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: getMyBannedUsersQueryKey() }),
          queryClient.invalidateQueries({ queryKey: getPostListQueryKey() }),
          queryClient.invalidateQueries({ queryKey: getCommentsQueryKey() }),
          queryClient.invalidateQueries({ queryKey: getUserFollowCountsQueryKey(userId) }),
          ...(me
            ? [
                queryClient.invalidateQueries({ queryKey: getUserFollowingsQueryKey(me.id) }),
                queryClient.invalidateQueries({ queryKey: getUserFollowCountsQueryKey(me.id) }),
              ]
            : []),
        ]);
        onSuccess();
      },
      onError,
    },
  });

  const blockUser = () => {
    if (!me || me.id === userId || mutation.isPending) return;
    mutation.mutate({ targetUserId: userId });
  };

  return { blockUser, isPending: mutation.isPending };
};
