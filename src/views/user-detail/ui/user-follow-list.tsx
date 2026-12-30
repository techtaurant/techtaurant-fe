'use client';

import Link from 'next/link';

import { useGetMe, useGetMyBannedUsers, UserAvatar } from '@/entities/user';
import { UserFollowButton } from '@/features/user-follow';
import type { UserFollowListItemResponse } from '@/shared/api/generated';
import { getProfilePath } from '@/shared/config/navigation';
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from '@/shared/ui/item';
import { LoadErrorState } from '@/shared/ui/load-error-state';

const LOAD_ERROR_TITLE = '목록을 불러오지 못했어요.';

type Props = {
  users: UserFollowListItemResponse[];
  isPending: boolean;
  isError: boolean;
  emptyMessage: string;
  onRetry: () => void;
  onUserClick: () => void;
};

export function UserFollowList({ users, isPending, isError, emptyMessage, onRetry, onUserClick }: Props) {
  if (isPending) {
    return <p className="text-muted-foreground py-12 text-center text-sm">목록을 불러오는 중입니다.</p>;
  }

  if (isError) {
    return (
      <div className="py-6">
        <LoadErrorState title={LOAD_ERROR_TITLE} onRetry={onRetry} />
      </div>
    );
  }

  if (users.length === 0) {
    return <p className="text-muted-foreground py-12 text-center text-sm">{emptyMessage}</p>;
  }

  return (
    <ItemGroup density="flush">
      {users.map((user) => (
        <Item key={user.userId} role="listitem">
          <Link
            href={getProfilePath(user.userId)}
            onClick={onUserClick}
            className="focus-visible:ring-ring/50 flex min-w-0 flex-1 items-center gap-3 rounded-md outline-none hover:underline focus-visible:ring-3"
          >
            {/* 이름이 바로 옆에 있으므로 화면 낭독기에는 숨긴다. */}
            <ItemMedia aria-hidden>
              <UserAvatar userId={user.userId} name={user.name} profileImageUrl={user.profileImageUrl} />
            </ItemMedia>
            <ItemContent>
              <ItemTitle className="line-clamp-1">{user.name}</ItemTitle>
              <ItemDescription>@{user.handle}</ItemDescription>
            </ItemContent>
          </Link>
          <ItemActions>
            <UserFollowAction userId={user.userId} />
          </ItemActions>
        </Item>
      ))}
    </ItemGroup>
  );
}

// 내 줄에는 UserFollowButton이 버튼을 그리지 않는다.
function UserFollowAction({ userId }: { userId: string }) {
  const { data: me } = useGetMe();
  const { data: bannedUsers = [], isLoading } = useGetMyBannedUsers({ enabled: me !== undefined });

  // 차단한 사람인지 알기 전에 버튼을 보이면, 차단한 사람의 줄에 잠깐 나타났다 사라진다.
  if (isLoading || bannedUsers.some((bannedUser) => bannedUser.userId === userId)) return null;

  return <UserFollowButton userId={userId} variant="outline" />;
}
