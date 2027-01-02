'use client';

import { useState } from 'react';

import type { UserProfileResponse } from '@/shared/api/generated';
import { UserFollowDialog } from '@/views/user-detail/ui/user-follow-dialog';
import { UserOrganizationList } from '@/views/user-detail/ui/user-organization-list';
import { UserProfileActions } from '@/views/user-detail/ui/user-profile-actions';
import { UserProfileMoreMenu } from '@/views/user-detail/ui/user-profile-more-menu';
import { OwnerHeader } from '@/widgets/owner-page';

type Props = {
  profile: UserProfileResponse;
};

export function UserProfileHeader({ profile }: Props) {
  const { id, name, handle, bio, profileImageUrl, followerCount, isBanned } = profile;
  const [isFollowDialogOpen, setIsFollowDialogOpen] = useState(false);

  return (
    <OwnerHeader name={name} caption={`@${handle}`} avatar={{ id, name, imageUrl: profileImageUrl ?? null }}>
      {bio && <p className="text-base wrap-break-word whitespace-pre-wrap">{bio}</p>}
      <div className="flex items-center">
        <FollowerCountButton
          userName={name}
          followerCount={followerCount}
          onClick={() => setIsFollowDialogOpen(true)}
        />
        {!isBanned && <UserProfileMoreMenu userId={id} userName={name} />}
      </div>
      <UserFollowDialog userId={id} open={isFollowDialogOpen} onOpenChange={setIsFollowDialogOpen} />
      <UserOrganizationList userId={id} />
      <UserProfileActions userId={id} userName={name} isBanned={isBanned} />
    </OwnerHeader>
  );
}

type FollowerCountButtonProps = {
  userName: string;
  followerCount: number;
  onClick: () => void;
};

function FollowerCountButton({ userName, followerCount, onClick }: FollowerCountButtonProps) {
  const formattedFollowerCount = followerCount.toLocaleString('ko-KR');

  return (
    // 줄 간격을 벌리지 않고 누르는 높이만 44px로 넓힌다.
    <button
      type="button"
      data-testid="profile-follower-count"
      aria-label={`${userName} 님의 팔로워 ${formattedFollowerCount}명 보기`}
      className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 relative rounded-md text-sm transition-colors outline-none after:absolute after:inset-x-0 after:-inset-y-3 focus-visible:ring-3"
      onClick={onClick}
    >
      팔로워 <span className="text-foreground font-bold tabular-nums">{formattedFollowerCount}</span>명
    </button>
  );
}
