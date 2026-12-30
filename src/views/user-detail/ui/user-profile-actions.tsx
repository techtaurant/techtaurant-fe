'use client';

import { useRouter } from 'next/navigation';

import { useGetMe } from '@/entities/user';
import { ProfileEditButton } from '@/features/profile-edit';
import { UserBlockButton } from '@/features/user-block';
import { UserFollowButton } from '@/features/user-follow';

type Props = {
  userId: string;
  userName: string;
};

export function UserProfileActions({ userId, userName }: Props) {
  const router = useRouter();
  const { data: me } = useGetMe();

  if (me?.id === userId) return <ProfileEditButton />;

  return (
    // 로그인을 확인하는 동안에는 두 버튼이 모두 없다. 빈 줄이 간격을 차지하지 않게 숨긴다.
    <div className="flex items-center gap-3 empty:hidden">
      <UserFollowButton userId={userId} className="min-w-30" />
      <UserBlockButton userId={userId} userName={userName} onSuccess={() => router.replace('/posts')} />
    </div>
  );
}
