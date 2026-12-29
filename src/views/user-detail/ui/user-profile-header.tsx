'use client';

import { useRouter } from 'next/navigation';

import { useGetUserFollowCounts, UserProfileInfo } from '@/entities/user';
import { UserBlockButton } from '@/features/user-block';
import { UserFollowButton } from '@/features/user-follow';
import type { UserProfileResponse } from '@/shared/api/generated';
import { useOpenUserFollowModal } from '@/views/user-detail/lib/use-open-user-follow-modal';

type Props = {
  profile: UserProfileResponse;
};

export function UserProfileHeader({ profile }: Props) {
  const { id: userId, name } = profile;
  const router = useRouter();
  const { data: counts } = useGetUserFollowCounts(userId);
  const openUserFollowModal = useOpenUserFollowModal(userId);

  return (
    <div className="mb-6 flex flex-col gap-4 px-1 md:flex-row md:items-center md:justify-between">
      <UserProfileInfo
        name={name}
        profileImageUrl={profile.profileImageUrl ?? ''}
        followerCount={counts?.followerCount ?? 0}
        followingCount={counts?.followingCount ?? 0}
        onFollowersClick={() => openUserFollowModal('followers')}
        onFollowingsClick={() => openUserFollowModal('followings')}
      />
      <div className="flex items-center gap-3 md:shrink-0">
        <UserFollowButton userId={userId} />
        <UserBlockButton userId={userId} userName={name} onSuccess={() => router.replace('/posts')} />
      </div>
    </div>
  );
}
