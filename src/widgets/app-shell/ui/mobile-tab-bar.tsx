'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { MouseEvent } from 'react';

import { startGoogleLogin, useGetMe } from '@/entities/user';
import { cn } from '@/shared/lib/cn';
import {
  getMobileTabItems,
  PROFILE_TAB,
  type ShellNavItem,
  type UnreadKind,
} from '@/widgets/app-shell/config/navigation';
import { isNavPathActive } from '@/widgets/app-shell/lib/is-nav-path-active';
import { UnreadDescription, UnreadDot } from '@/widgets/app-shell/ui/unread-dot';

const TAB_CLASS =
  'focus-visible:ring-ring flex flex-1 flex-col items-center justify-center gap-1 rounded-md transition-colors duration-150 ease-out outline-none focus-visible:ring-2 focus-visible:ring-inset active:scale-97 motion-reduce:transition-none motion-reduce:active:scale-100';

type Props = {
  unreadKinds: Record<UnreadKind, boolean>;
};

// 768px 미만에서만 보인다.
export function MobileTabBar({ unreadKinds }: Props) {
  const pathname = usePathname();
  const { data: me, isFetched } = useGetMe();
  const isLoggedOut = isFetched && !me;

  // 확인이 끝나기 전에는 이동을 막지 않는다. 옮겨 간 화면이 로그인 확인을 이어 받는다.
  const handleLoginRequiredClick = (event: MouseEvent<HTMLAnchorElement>, href: string) => {
    if (!isLoggedOut) return;

    event.preventDefault();
    startGoogleLogin(href);
  };

  return (
    <nav aria-label="하단 메뉴" className="bg-card px-safe-area pb-safe-area fixed inset-x-0 bottom-0 z-20 md:hidden">
      <ul className="h-tab-bar flex items-stretch">
        {getMobileTabItems(me?.id).map((tabItem) => {
          const { href, isLoginRequired, unreadKind } = tabItem;
          const isActive = isNavPathActive(href, pathname);

          return (
            <li key={href} className="flex flex-1">
              <Link
                href={href}
                aria-current={isActive ? 'page' : undefined}
                onClick={isLoginRequired ? (event) => handleLoginRequiredClick(event, href) : undefined}
                className={cn(TAB_CLASS, isActive ? 'text-foreground font-bold' : 'text-muted-foreground')}
              >
                <TabLabel {...tabItem} isUnread={!!unreadKind && unreadKinds[unreadKind]} />
              </Link>
            </li>
          );
        })}
        {!me && (
          <li className="flex flex-1">
            <button
              type="button"
              onClick={() => isLoggedOut && startGoogleLogin()}
              className={cn(TAB_CLASS, 'text-muted-foreground')}
            >
              <TabLabel {...PROFILE_TAB} />
            </button>
          </li>
        )}
      </ul>
    </nav>
  );
}

type TabLabelProps = Pick<ShellNavItem, 'label' | 'icon' | 'unreadKind'> & {
  isUnread?: boolean;
};

function TabLabel({ label, icon: Icon, unreadKind, isUnread = false }: TabLabelProps) {
  return (
    <>
      <span className="relative">
        <Icon aria-hidden className="size-6" />
        {isUnread && unreadKind && <UnreadDot unreadKind={unreadKind} />}
      </span>
      <span className="text-tab-label">
        {label}
        {isUnread && unreadKind && <UnreadDescription unreadKind={unreadKind} />}
      </span>
    </>
  );
}
