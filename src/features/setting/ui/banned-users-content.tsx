'use client';

import { useQueryClient } from '@tanstack/react-query';
import { Ban } from 'lucide-react';

import { getCommentsQueryKey } from '@/entities/comment';
import { refreshCachedMessages } from '@/entities/message';
import { refreshCachedNotifications } from '@/entities/notification';
import { getUserProfileQueryKey, useDeleteMyBannedUser, useGetMyBannedUsers } from '@/entities/user';
import { BannedUserItem } from '@/features/setting/ui/banned-user-item';
import { refreshCachedBlockFilteredLists } from '@/shared/api/refresh-cached-lists';
import { LoadErrorState } from '@/shared/ui/load-error-state';
import { toast } from '@/shared/ui/toast';

const BANNED_USERS_LOADING_MESSAGE = '차단한 계정을 불러오는 중입니다.';
const EMPTY_BANNED_USERS_MESSAGE = '차단한 계정이 없어요';
const LOAD_ERROR_TITLE = '차단한 계정을 불러오지 못했어요.';
const UNBAN_FAILED_MESSAGE = '차단을 해제하지 못했어요. 잠시 후 다시 시도해 주세요.';

export function BannedUsersContent() {
  const queryClient = useQueryClient();
  const { data: bannedUsers, isPending, refetch: refetchBannedUsers } = useGetMyBannedUsers();

  const deleteMyBannedUser = useDeleteMyBannedUser();

  const unbanningUserId = deleteMyBannedUser.isPending ? deleteMyBannedUser.variables?.targetUserId : null;

  const handleUnbanClick = async (targetUserId: string) => {
    if (deleteMyBannedUser.isPending) return;

    try {
      // mutate에 넘긴 콜백은 응답 전에 창을 닫으면 불리지 않는다.
      await deleteMyBannedUser.mutateAsync({ targetUserId });
    } catch {
      toast.error(UNBAN_FAILED_MESSAGE);
      return;
    }

    refreshCachedNotifications(queryClient);
    await Promise.all([
      refreshCachedMessages(queryClient),
      queryClient.invalidateQueries({ queryKey: getCommentsQueryKey() }),
      refreshCachedBlockFilteredLists(queryClient),
      queryClient.invalidateQueries({ queryKey: getUserProfileQueryKey(targetUserId) }),
    ]);
  };

  if (isPending) {
    return (
      <div className="text-muted-foreground flex h-full items-center justify-center text-sm">
        {BANNED_USERS_LOADING_MESSAGE}
      </div>
    );
  }

  if (!bannedUsers) {
    return (
      <div className="flex h-full">
        <LoadErrorState title={LOAD_ERROR_TITLE} onRetry={refetchBannedUsers} />
      </div>
    );
  }

  if (bannedUsers.length === 0) {
    return (
      <div className="text-muted-foreground flex h-full flex-col items-center justify-center gap-4">
        <div className="bg-muted rounded-xl p-3">
          <Ban className="h-7 w-7" />
        </div>
        <p className="text-sm font-medium">{EMPTY_BANNED_USERS_MESSAGE}</p>
      </div>
    );
  }

  return (
    <ul className="space-y-2">
      {bannedUsers.map((user) => (
        <BannedUserItem
          key={user.userId}
          userId={user.userId}
          name={user.name}
          profileImageUrl={user.profileImageUrl ?? ''}
          isUnbanning={unbanningUserId === user.userId}
          onUnban={() => handleUnbanClick(user.userId)}
        />
      ))}
    </ul>
  );
}
