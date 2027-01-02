'use client';

import { useQueryClient } from '@tanstack/react-query';
import { UserX } from 'lucide-react';

import { type MessageResponse, refreshCachedMessages } from '@/entities/message';
import { refreshCachedNotifications } from '@/entities/notification';
import {
  getMyBannedUsersQueryKey,
  getUserFollowCountsQueryKey,
  getUserFollowersQueryKey,
  getUserFollowingsQueryKey,
  getUserProfileQueryKey,
  useBanUser,
  useGetMe,
} from '@/entities/user';
import { refreshCachedBlockFilteredLists } from '@/shared/api/refresh-cached-lists';
import { toast } from '@/shared/ui/toast';

type Params = {
  author: MessageResponse['author'];
  onBlocked: () => void;
};

export const useMessageAuthorBlock = ({ author, onBlocked }: Params) => {
  const queryClient = useQueryClient();
  const { data: me } = useGetMe();
  const canBlockAuthor = me !== undefined && me.id !== author.id;

  const { mutate, isPending: isBlocking } = useBanUser({
    // 메시지를 다시 읽으면 이 메뉴가 사라질 수 있다. mutate에 넘긴 함수는 그때 불리지 않으므로 여기에 둔다.
    mutation: {
      onSuccess: async () => {
        refreshCachedNotifications(queryClient);
        // 차단하면 서버가 서로의 팔로우를 함께 풀어 두 사람의 수와 목록이 바뀐다.
        const userIds = me ? [me.id, author.id] : [author.id];
        const outdatedQueryKeys = [
          getMyBannedUsersQueryKey(),
          ...userIds.flatMap((userId) => [
            getUserProfileQueryKey(userId),
            getUserFollowersQueryKey(userId),
            getUserFollowingsQueryKey(userId),
            getUserFollowCountsQueryKey(userId),
          ]),
        ];
        await Promise.all([
          refreshCachedMessages(queryClient, author.id),
          refreshCachedBlockFilteredLists(queryClient),
          ...outdatedQueryKeys.map((queryKey) => queryClient.invalidateQueries({ queryKey })),
        ]);
        onBlocked();
        toast(`${author.name}님을 차단했어요`, { icon: <UserX aria-hidden className="size-4" /> });
      },
      onError: () => {
        toast.error(`${author.name}님을 차단하지 못했어요. 잠시 후 다시 시도해 주세요.`);
      },
    },
  });

  const blockAuthor = () => mutate({ targetUserId: author.id });

  return { canBlockAuthor, isBlocking, blockAuthor };
};
