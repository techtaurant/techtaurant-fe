'use client';

import { useQueryClient } from '@tanstack/react-query';

import { getCommentsQueryKey } from '@/entities/comment';
import { refreshCachedMessages } from '@/entities/message';
import { refreshCachedNotifications } from '@/entities/notification';
import {
  getMyBannedUsersQueryKey,
  getUserFollowingsQueryKey,
  getUserProfileQueryKey,
  useBanUser,
  useGetMe,
} from '@/entities/user';
import { refreshCachedBlockFilteredLists } from '@/shared/api/refresh-cached-lists';

type BlockCommentAuthorParams = {
  targetUserId: string;
  onError?: () => void;
  onSuccess?: () => void;
};

export const useCommentAuthorBlock = () => {
  const queryClient = useQueryClient();
  const { data: me } = useGetMe();
  const currentUserId = me?.id;
  const banUserMutation = useBanUser({
    mutation: { onSuccess: () => refreshCachedNotifications(queryClient) },
  });

  const invalidateCommentAuthorBlockQueries = async (blockedUserId: string) => {
    // 메시지가 많으면 다시 읽기가 오래 걸린다. 차단 알림과 창 닫기가 이를 기다리지 않게 한다.
    void refreshCachedMessages(queryClient, blockedUserId);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: getMyBannedUsersQueryKey() }),
      queryClient.invalidateQueries({ queryKey: getCommentsQueryKey() }),
      refreshCachedBlockFilteredLists(queryClient),
      queryClient.invalidateQueries({ queryKey: getUserProfileQueryKey(blockedUserId) }),
      ...(currentUserId ? [queryClient.invalidateQueries({ queryKey: getUserFollowingsQueryKey(currentUserId) })] : []),
    ]);
  };

  const blockCommentAuthor = ({ targetUserId, onError, onSuccess }: BlockCommentAuthorParams) => {
    if (!currentUserId || currentUserId === targetUserId) return;

    banUserMutation.mutate(
      { targetUserId },
      {
        onError: () => {
          onError?.();
        },
        onSuccess: async () => {
          await invalidateCommentAuthorBlockQueries(targetUserId);
          onSuccess?.();
        },
      },
    );
  };

  return {
    blockCommentAuthor,
    isCommentAuthorBlocking: banUserMutation.isPending,
  };
};
