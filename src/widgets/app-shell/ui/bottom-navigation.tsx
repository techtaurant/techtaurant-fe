'use client';

import { UserRound } from 'lucide-react';
import type { MouseEvent } from 'react';

import { useGetMe } from '@/entities/user';
import { startGoogleLogin } from '@/features/auth/lib/login';
import { cn } from '@/shared/lib/cn';
import { getMyProfileTabItem, MOBILE_TAB_ITEMS } from '@/widgets/app-shell/config/navigation';
import { BottomNavigationLink } from '@/widgets/app-shell/ui/bottom-navigation-link';

export function BottomNavigation() {
  const { data: me } = useGetMe();
  const tabItems = me ? [...MOBILE_TAB_ITEMS, getMyProfileTabItem(me.id)] : MOBILE_TAB_ITEMS;

  const handleAuthRequiredClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (me) return true;

    event.preventDefault();
    startGoogleLogin();
    return false;
  };

  return (
    <nav
      aria-label="하단 메뉴"
      className={cn('border-border bg-background fixed inset-x-0 bottom-0 z-40 border-t', 'md:hidden')}
    >
      <div className={cn('mx-auto grid h-16 max-w-130 auto-cols-fr grid-flow-col px-2')}>
        {tabItems.map(({ label, href, icon: Icon, isLoginRequired }) => (
          <BottomNavigationLink key={href} href={href} onClick={isLoginRequired ? handleAuthRequiredClick : undefined}>
            <Icon className="h-5 w-5" />
            <span>{label}</span>
          </BottomNavigationLink>
        ))}
        {!me && (
          <button
            type="button"
            onClick={() => startGoogleLogin()}
            className="text-muted-foreground hover:text-foreground flex min-h-14 min-w-14 flex-col items-center justify-center gap-1 text-xs font-medium transition-colors"
          >
            <UserRound className="h-5 w-5" />
            <span>내 글</span>
          </button>
        )}
      </div>
    </nav>
  );
}
