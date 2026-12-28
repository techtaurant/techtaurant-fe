'use client';

import { useGetMe, UserAvatar } from '@/entities/user';
import { LoginButton } from '@/features/auth/ui/login-button';
import { cn } from '@/shared/lib/cn';
import { HeaderAuthSkeleton } from '@/widgets/app-shell/ui/header-auth-skeleton';
import { NotificationDropdown } from '@/widgets/app-shell/ui/notification-dropdown';
import { PostWriteLink } from '@/widgets/app-shell/ui/post-write-link';
import { ProfileMenu } from '@/widgets/app-shell/ui/profile-menu';

export function AuthSection() {
  const { data: me, isFetched } = useGetMe();

  // 로그아웃한 방문자는 다시 읽을 때마다 isPending이 되므로, 로그인 버튼이 깜빡이지 않게 첫 응답 전인지만 본다.
  if (!isFetched) {
    return <HeaderAuthSkeleton />;
  }

  if (!me) {
    return <LoginButton />;
  }

  return (
    <div className={cn('flex items-center gap-4')}>
      <PostWriteLink />
      <NotificationDropdown />
      <ProfileMenu
        user={me}
        side="bottom"
        align="end"
        trigger={
          <button
            type="button"
            aria-label={`${me.name} 내 프로필`}
            className="flex shrink-0 items-center gap-2 transition-opacity duration-200 hover:opacity-80"
          >
            <span aria-hidden>
              <UserAvatar userId={me.id} name={me.name} profileImageUrl={me.profileImageUrl} className="size-8" />
            </span>
            <span className="hidden text-sm font-medium md:inline">{me.name}</span>
          </button>
        }
      />
    </div>
  );
}
