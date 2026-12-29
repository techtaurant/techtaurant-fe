'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';

import { useGetMe } from '@/entities/user';
import { ProfileEditButton } from '@/features/profile-edit';
import { UserBlockButton, useUserUnblock } from '@/features/user-block';
import { UserFollowButton } from '@/features/user-follow';
import { Button } from '@/shared/ui/button';
import { toast } from '@/shared/ui/toast';

type Props = {
  userId: string;
  userName: string;
  isBanned: boolean;
};

export function UserProfileActions({ userId, userName, isBanned }: Props) {
  const router = useRouter();
  const { data: me } = useGetMe();
  const actionsRef = useRef<HTMLDivElement>(null);
  const wasBannedRef = useRef(isBanned);

  // 차단하거나 풀면 누른 버튼이 사라진다. 그래서 포커스를 잃었을 때만, 대신 생긴 버튼으로 옮긴다.
  useEffect(() => {
    const isBlockChanged = wasBannedRef.current !== isBanned;
    wasBannedRef.current = isBanned;
    if (isBlockChanged && document.activeElement === document.body) {
      actionsRef.current?.querySelector('button')?.focus();
    }
  }, [isBanned]);

  if (me?.id === userId) return <ProfileEditButton />;

  return (
    // 로그인을 확인하는 동안에는 버튼이 모두 없다. 빈 줄이 간격을 차지하지 않게 숨긴다.
    <div ref={actionsRef} className="flex items-center gap-3 empty:hidden">
      {isBanned ? (
        <UserUnblockButton userId={userId} userName={userName} />
      ) : (
        <>
          <UserFollowButton userId={userId} className="min-w-30" />
          <UserBlockButton userId={userId} userName={userName} onSuccess={() => router.replace('/posts')} />
        </>
      )}
    </div>
  );
}

function UserUnblockButton({ userId, userName }: Pick<Props, 'userId' | 'userName'>) {
  const { isUnblocking, unblockUser } = useUserUnblock({
    userId,
    onError: () => toast.error(`${userName}님의 차단을 해제하지 못했어요. 잠시 후 다시 시도해 주세요.`),
  });

  return (
    <Button variant="outline" className="w-full" disabled={isUnblocking} focusableWhenDisabled onClick={unblockUser}>
      차단 해제
    </Button>
  );
}
