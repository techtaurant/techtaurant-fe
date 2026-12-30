'use client';

import { PanelLeft, UserRound } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { startGoogleLogin, useGetMe, UserAvatar } from '@/entities/user';
import type { JoinedRoomResponse, UserResponse } from '@/shared/api/generated';
import { SITE_NAME } from '@/shared/config';
import { HOME_PATH } from '@/shared/config/navigation';
import { LogoMark } from '@/shared/ui/logo-mark';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarTrigger,
  useSidebar,
} from '@/shared/ui/sidebar';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip';
import { type ShellNavItem, SIDEBAR_NAV_ITEMS, type UnreadKind } from '@/widgets/app-shell/config/navigation';
import { isNavPathActive } from '@/widgets/app-shell/lib/is-nav-path-active';
import { LibraryLists } from '@/widgets/app-shell/ui/library-lists';
import { ProfileMenu } from '@/widgets/app-shell/ui/profile-menu';
import { UnreadDescription, UnreadDot } from '@/widgets/app-shell/ui/unread-dot';

const SIDEBAR_ID = 'primary-sidebar';

// 아이콘 레일로 접히면 이름은 화면에서 감추고 화면 낭독기와 툴팁으로만 남긴다.
const LABEL_IN_RAIL_CLASS = 'group-data-[collapsible=icon]:sr-only';

type Props = {
  isLibraryReady: boolean;
  joinedRooms: JoinedRoomResponse[] | null | undefined;
  unreadKinds: Record<UnreadKind, boolean>;
  onProfileEditOpen: () => void;
};

export function AppSidebar({ isLibraryReady, joinedRooms, unreadKinds, onProfileEditOpen }: Props) {
  const pathname = usePathname();
  const { open } = useSidebar();
  const { data: me, isFetched } = useGetMe();
  const visibleNavItems = SIDEBAR_NAV_ITEMS.filter((navItem) => !navItem.isLoginRequired || me);

  return (
    <Sidebar id={SIDEBAR_ID} variant="floating" collapsible="icon">
      <SidebarHeader height="navigation">
        <div className="flex h-full items-center justify-between gap-2">
          {open && <LogoLink />}
          <ToggleButton />
        </div>
      </SidebarHeader>
      <SidebarContent>
        <div className="pt-2">
          <SidebarGroup spacing="flush">
            <nav aria-label="주 메뉴">
              <SidebarMenu>
                {visibleNavItems.map((navItem) => (
                  <NavMenuItem
                    key={navItem.href}
                    navItem={navItem}
                    isActive={isNavPathActive(navItem.href, pathname)}
                    isUnread={!!navItem.unreadKind && unreadKinds[navItem.unreadKind]}
                  />
                ))}
              </SidebarMenu>
            </nav>
          </SidebarGroup>
        </div>
        {open && isLibraryReady && <LibraryLists rooms={joinedRooms} pathname={pathname} />}
      </SidebarContent>
      <SidebarFooter>
        {/* 로그아웃한 방문자는 다시 읽을 때마다 isPending이 되므로, 로그인 버튼이 깜빡이지 않게 첫 응답 전인지만 본다. */}
        {!isFetched && <AuthSkeleton />}
        {isFetched && (
          <SidebarMenu>
            <SidebarMenuItem>
              {/* 사이드바는 화면을 옮겨도 남으므로 key로 새로 만들어 열린 메뉴를 닫는다. */}
              {me ? (
                <MyProfileButton key={pathname} me={me} onProfileEditOpen={onProfileEditOpen} />
              ) : (
                <SidebarLoginButton />
              )}
            </SidebarMenuItem>
          </SidebarMenu>
        )}
      </SidebarFooter>
    </Sidebar>
  );
}

function LogoLink() {
  return (
    <Link
      href={HOME_PATH}
      aria-label={`${SITE_NAME} 홈`}
      className="focus-visible:ring-sidebar-ring flex h-11 min-w-0 items-center rounded-md px-3 outline-none focus-visible:ring-2"
    >
      <LogoMark wordmark />
    </Link>
  );
}

// 접을 때와 펼칠 때 버튼 요소가 바뀌면 누른 사람의 포커스가 사라지므로, 요소 하나의 이름과 모양만 바꾼다.
function ToggleButton() {
  const { open } = useSidebar();

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <SidebarTrigger
            aria-label={open ? '사이드바 접기' : '사이드바 펼치기'}
            aria-controls={SIDEBAR_ID}
            aria-expanded={open}
            size={open ? 'icon' : 'icon-sidebar'}
            brandHover={!open}
          >
            {open ? <PanelLeft /> : <LogoThatTurnsIntoExpandIcon />}
          </SidebarTrigger>
        }
      />
      <TooltipContent side="right" hidden={open}>
        사이드바 펼치기
      </TooltipContent>
    </Tooltip>
  );
}

function LogoThatTurnsIntoExpandIcon() {
  return (
    <>
      <LogoMark hoverSwitch />
      <PanelLeft className="absolute size-5 opacity-0 transition-opacity duration-150 group-hover/brand-toggle:opacity-100 group-focus-visible/brand-toggle:opacity-100 motion-reduce:transition-none" />
    </>
  );
}

type NavMenuItemProps = {
  navItem: ShellNavItem;
  isActive: boolean;
  isUnread: boolean;
};

function NavMenuItem({ navItem: { label, href, icon: Icon, unreadKind }, isActive, isUnread }: NavMenuItemProps) {
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        size="navigation"
        isActive={isActive}
        tooltip={label}
        render={<Link href={href} aria-current={isActive ? 'page' : undefined} />}
      >
        <span className="relative flex size-5 shrink-0 items-center justify-center">
          <Icon aria-hidden className="size-5" />
          {isUnread && unreadKind && <UnreadDot unreadKind={unreadKind} />}
        </span>
        <span className="max-w-45 min-w-0 overflow-hidden whitespace-nowrap transition-(--transition-sidebar-label) duration-(--duration-sidebar-label) ease-linear group-data-[state=collapsed]:max-w-0 group-data-[state=collapsed]:opacity-0 group-data-[state=expanded]:delay-80 motion-reduce:transition-none motion-reduce:delay-0">
          {label}
          {isUnread && unreadKind && <UnreadDescription unreadKind={unreadKind} />}
        </span>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}

function AuthSkeleton() {
  return (
    <div role="status" className="flex h-12 items-center gap-2 p-2">
      <span className="bg-muted size-8 shrink-0 animate-pulse rounded-full" />
      <span className="bg-muted h-4 w-24 animate-pulse rounded group-data-[collapsible=icon]:hidden" />
      <span className="sr-only">로그인 상태를 확인하는 중입니다.</span>
    </div>
  );
}

function SidebarLoginButton() {
  return (
    <SidebarMenuButton size="lg" variant="outline" tooltip="로그인" onClick={() => startGoogleLogin()}>
      <UserRound aria-hidden />
      <span className={LABEL_IN_RAIL_CLASS}>로그인</span>
    </SidebarMenuButton>
  );
}

type MyProfileButtonProps = {
  me: UserResponse;
  onProfileEditOpen: () => void;
};

function MyProfileButton({ me, onProfileEditOpen }: MyProfileButtonProps) {
  const { open } = useSidebar();

  return (
    <ProfileMenu
      user={me}
      side={open ? 'top' : 'right'}
      align={open ? 'start' : 'end'}
      onProfileEditOpen={onProfileEditOpen}
      trigger={
        <SidebarMenuButton size="lg" tooltip="내 프로필">
          <span aria-hidden>
            <UserAvatar userId={me.id} name={me.name} profileImageUrl={me.profileImageUrl} className="size-8" />
          </span>
          <span className={LABEL_IN_RAIL_CLASS}>
            {me.name}
            <span className="sr-only"> 내 프로필</span>
          </span>
        </SidebarMenuButton>
      }
    />
  );
}
