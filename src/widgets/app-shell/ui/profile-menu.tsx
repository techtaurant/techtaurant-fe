'use client';

import { LogOut, Settings } from 'lucide-react';
import Link from 'next/link';
import { useTheme } from 'next-themes';
import type { ReactElement } from 'react';

import { UserAvatar } from '@/entities/user';
import { requestLogout } from '@/features/auth/lib/logout';
import { THEME_OPTIONS, useOpenSettingModal } from '@/features/setting';
import type { UserResponse } from '@/shared/api/generated';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu';
import { toast } from '@/shared/ui/toast';
import {
  getProfileMenuContentItems,
  PROFILE_MENU_TOOL_ITEMS,
  type ShellNavItem,
} from '@/widgets/app-shell/config/navigation';

const LOGOUT_FAILED_MESSAGE = '로그아웃하지 못했어요. 잠시 후 다시 시도해 주세요.';

type Props = {
  user: UserResponse;
  trigger: ReactElement;
  side: 'top' | 'right' | 'bottom';
  align: 'start' | 'end';
};

export function ProfileMenu({ user, trigger, side, align }: Props) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={trigger} />
      <DropdownMenuContent side={side} align={align} className="w-64">
        <ProfileMenuHeader user={user} />
        <DropdownMenuSeparator />
        <LinkGroup label="내 콘텐츠" navItems={getProfileMenuContentItems(user.id)} />
        <DropdownMenuSeparator />
        {PROFILE_MENU_TOOL_ITEMS.length > 0 && (
          <>
            <LinkGroup label="도구" navItems={PROFILE_MENU_TOOL_ITEMS} />
            <DropdownMenuSeparator />
          </>
        )}
        <ThemeGroup />
        <DropdownMenuSeparator />
        <AccountGroup />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ProfileMenuHeader({ user }: Pick<Props, 'user'>) {
  return (
    <div className="flex items-center gap-3 px-3 py-2">
      <span aria-hidden>
        <UserAvatar userId={user.id} name={user.name} profileImageUrl={user.profileImageUrl} className="size-10" />
      </span>
      <div className="flex min-w-0 flex-col">
        <span className="truncate text-sm font-bold">{user.name}</span>
        <span className="text-muted-foreground truncate text-sm">{user.email}</span>
      </div>
    </div>
  );
}

function LinkGroup({ label, navItems }: { label: string; navItems: ShellNavItem[] }) {
  return (
    <DropdownMenuGroup>
      <DropdownMenuLabel>{label}</DropdownMenuLabel>
      {navItems.map((navItem) => (
        <DropdownMenuItem key={navItem.href} render={<Link href={navItem.href} />}>
          <navItem.icon aria-hidden />
          {navItem.label}
        </DropdownMenuItem>
      ))}
    </DropdownMenuGroup>
  );
}

function ThemeGroup() {
  const { theme, setTheme } = useTheme();

  return (
    <DropdownMenuGroup>
      <DropdownMenuLabel>화면 모드</DropdownMenuLabel>
      <DropdownMenuRadioGroup value={theme} onValueChange={setTheme}>
        {THEME_OPTIONS.map((themeOption) => (
          <DropdownMenuRadioItem key={themeOption.value} value={themeOption.value}>
            <themeOption.icon aria-hidden />
            {themeOption.label}
          </DropdownMenuRadioItem>
        ))}
      </DropdownMenuRadioGroup>
    </DropdownMenuGroup>
  );
}

function AccountGroup() {
  const openSettingModal = useOpenSettingModal();

  const handleLogout = async () => {
    try {
      await requestLogout();
      window.location.reload();
    } catch {
      toast.error(LOGOUT_FAILED_MESSAGE);
    }
  };

  return (
    <DropdownMenuGroup>
      <DropdownMenuLabel>계정</DropdownMenuLabel>
      <DropdownMenuItem onClick={openSettingModal}>
        <Settings aria-hidden />
        설정
      </DropdownMenuItem>
      <DropdownMenuItem onClick={handleLogout}>
        <LogOut aria-hidden />
        로그아웃
      </DropdownMenuItem>
    </DropdownMenuGroup>
  );
}
