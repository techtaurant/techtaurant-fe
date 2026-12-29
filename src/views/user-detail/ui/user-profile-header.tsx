'use client';

import { useRouter } from 'next/navigation';

import { UserBlockButton } from '@/features/user-block';
import { UserFollowButton } from '@/features/user-follow';
import type { UserProfileResponse } from '@/shared/api/generated';
import { useOpenUserFollowModal } from '@/views/user-detail/lib/use-open-user-follow-modal';
import { UserOrganizationList } from '@/views/user-detail/ui/user-organization-list';
import { OwnerHeader } from '@/widgets/owner-page';

type Props = {
  profile: UserProfileResponse;
};

export function UserProfileHeader({ profile }: Props) {
  const router = useRouter();
  const { id, name, handle, bio, profileImageUrl, followerCount } = profile;
  const openUserFollowModal = useOpenUserFollowModal(id);

  return (
    <OwnerHeader name={name} caption={`@${handle}`} avatar={{ id, name, imageUrl: profileImageUrl ?? null }}>
      {bio && <p className="text-base wrap-break-word whitespace-pre-wrap">{bio}</p>}
      <FollowerCountButton
        userName={name}
        followerCount={followerCount}
        onClick={() => openUserFollowModal('followers')}
      />
      <UserOrganizationList userId={id} />
      {/* 내 프로필에는 두 버튼이 모두 없다. 빈 줄이 간격을 차지하지 않게 숨긴다. */}
      <div className="flex items-center gap-3 empty:hidden">
        <UserFollowButton userId={id} />
        <UserBlockButton userId={id} userName={name} onSuccess={() => router.replace('/posts')} />
      </div>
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
      className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 relative self-start rounded-md text-sm transition-colors outline-none after:absolute after:inset-x-0 after:-inset-y-3 focus-visible:ring-3"
      onClick={onClick}
    >
      팔로워 <span className="text-foreground font-bold tabular-nums">{formattedFollowerCount}</span>명
    </button>
  );
}
