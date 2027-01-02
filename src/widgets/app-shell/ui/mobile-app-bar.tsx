'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useSyncExternalStore } from 'react';

import { useGetMe } from '@/entities/user';
import { LoginButton } from '@/features/auth/ui/login-button';
import { SITE_NAME } from '@/shared/config';
import { HOME_PATH } from '@/shared/config/navigation';
import { LogoMark } from '@/shared/ui/logo-mark';
import { Skeleton } from '@/shared/ui/skeleton';
import { getScreenTitle } from '@/widgets/app-shell/lib/get-screen-title';
import { ProfileMenuDrawer } from '@/widgets/app-shell/ui/profile-menu-drawer';

const subscribeToScroll = (onChange: () => void) => {
  window.addEventListener('scroll', onChange, { passive: true });

  return () => window.removeEventListener('scroll', onChange);
};

const useIsPageScrolled = () =>
  useSyncExternalStore(
    subscribeToScroll,
    () => window.scrollY > 0,
    () => false,
  );

// 768px 미만에서만 보인다. 맨 위에서는 바탕이 비치고, 내리면 표면색으로 채운다.
type Props = {
  onProfileEditOpen: () => void;
};

export function MobileAppBar({ onProfileEditOpen }: Props) {
  const pathname = usePathname();
  const { data: me } = useGetMe();
  const isScrolled = useIsPageScrolled();
  const screenTitle = getScreenTitle(pathname, me?.id);

  return (
    <header
      data-testid="mobile-app-bar"
      data-scrolled={isScrolled}
      className="data-[scrolled=true]:bg-card h-app-header sticky top-0 z-20 flex items-center justify-between gap-3 px-4 transition-colors duration-200 ease-out md:hidden"
    >
      <div className="flex items-center gap-3">
        <Link
          href={HOME_PATH}
          aria-label={`${SITE_NAME} 홈`}
          className="focus-visible:ring-ring flex h-11 min-w-11 items-center justify-center rounded-md outline-none focus-visible:ring-2"
        >
          <LogoMark />
        </Link>
        {screenTitle && <p className="text-lg font-bold">{screenTitle}</p>}
      </div>
      <MyMenu onProfileEditOpen={onProfileEditOpen} />
      {/* 앱바는 화면을 옮겨도 남으므로, key로 새로 만들어 오래된 내 정보를 다시 읽는다. */}
      <StaleMeRefresher key={pathname} />
    </header>
  );
}

function MyMenu({ onProfileEditOpen }: Props) {
  const { data: me, isFetched } = useGetMe();

  // 로그아웃한 방문자는 다시 읽을 때마다 isPending이 되므로, 로그인 버튼이 깜빡이지 않게 첫 응답 전인지만 본다.
  if (!isFetched) {
    return (
      <div role="status">
        <Skeleton className="size-9" />
        <span className="sr-only">로그인 상태를 확인하는 중입니다.</span>
      </div>
    );
  }

  if (!me) return <LoginButton />;

  return <ProfileMenuDrawer user={me} onProfileEditOpen={onProfileEditOpen} />;
}

// 그리는 것이 없다. 조회하는 컴포넌트가 새로 생기면 60초가 지난 값을 다시 읽는다.
function StaleMeRefresher() {
  useGetMe();

  return null;
}
