'use client';

import { Check, Menu } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTheme } from 'next-themes';
import { type ReactNode, useId, useState } from 'react';

import { ProfileEditDialog } from '@/features/profile-edit';
import { BannedUsersDialog, LanguageDialog, THEME_OPTIONS } from '@/features/setting';
import type { UserResponse } from '@/shared/api/generated';
import { Button, buttonVariants } from '@/shared/ui/button';
import { Drawer, DrawerContent, DrawerTitle, DrawerTrigger } from '@/shared/ui/drawer';
import { Separator } from '@/shared/ui/separator';
import {
  getProfileMenuContentItems,
  PROFILE_MENU_TOOL_ITEMS,
  type ShellNavItem,
} from '@/widgets/app-shell/config/navigation';
import { type AccountMenuItem, useAccountMenu } from '@/widgets/app-shell/model/use-account-menu';
import { ProfileMenuHeader } from '@/widgets/app-shell/ui/profile-menu';

const MENU_NAME = '내 프로필 메뉴';

type Props = {
  user: UserResponse;
};

// 모바일 앱바의 메뉴 버튼과, 아래에서 올라오는 시트다. 항목은 데스크톱 메뉴와 같은 정의에서 가져온다.
export function ProfileMenuDrawer({ user }: Props) {
  const pathname = usePathname();
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [lastPathname, setLastPathname] = useState(pathname);
  const { accountItems, profileEditDialogProps, languageDialogProps, bannedUsersDialogProps } = useAccountMenu();

  // 앱바는 화면을 옮겨도 남으므로, 뒤로 가기로 옮길 때도 시트를 닫는다. 시트가 연 창은 그대로 둔다.
  if (pathname !== lastPathname) {
    setLastPathname(pathname);
    setIsDrawerOpen(false);
  }

  const closeDrawer = () => setIsDrawerOpen(false);

  return (
    <>
      <Drawer open={isDrawerOpen} onOpenChange={setIsDrawerOpen}>
        <DrawerTrigger render={<Button variant="ghost" size="icon-touch" aria-label={MENU_NAME} />}>
          <Menu aria-hidden />
        </DrawerTrigger>
        <DrawerContent>
          <DrawerTitle className="sr-only">{MENU_NAME}</DrawerTitle>
          <div className="px-safe-area pb-safe-area overflow-y-auto">
            <div className="flex flex-col gap-2 p-2 pb-4">
              <ProfileMenuHeader user={user} />
              <Separator />
              <DrawerLinkGroup
                label="내 콘텐츠"
                navItems={getProfileMenuContentItems(user.id)}
                onNavigate={closeDrawer}
              />
              <Separator />
              {PROFILE_MENU_TOOL_ITEMS.length > 0 && (
                <>
                  <DrawerLinkGroup label="도구" navItems={PROFILE_MENU_TOOL_ITEMS} onNavigate={closeDrawer} />
                  <Separator />
                </>
              )}
              <DrawerThemeGroup />
              <Separator />
              <DrawerAccountGroup accountItems={accountItems} onSelect={closeDrawer} />
            </div>
          </div>
        </DrawerContent>
      </Drawer>
      <ProfileEditDialog {...profileEditDialogProps} />
      <LanguageDialog {...languageDialogProps} />
      <BannedUsersDialog {...bannedUsersDialogProps} />
    </>
  );
}

function DrawerGroup({ label, children }: { label: string; children: ReactNode }) {
  const labelId = useId();

  return (
    <div role="group" aria-labelledby={labelId} className="flex flex-col">
      <p id={labelId} className="text-muted-foreground px-3 py-1 text-xs font-medium">
        {label}
      </p>
      {children}
    </div>
  );
}

type DrawerLinkGroupProps = {
  label: string;
  navItems: ShellNavItem[];
  onNavigate: () => void;
};

function DrawerLinkGroup({ label, navItems, onNavigate }: DrawerLinkGroupProps) {
  return (
    <DrawerGroup label={label}>
      {navItems.map((navItem) => (
        // Button이 Link를 그리게 하면 화면 낭독기가 버튼으로 읽으므로, Link에 버튼 모양만 입힌다.
        <Link
          key={navItem.href}
          href={navItem.href}
          onClick={onNavigate}
          className={buttonVariants({ variant: 'ghost', className: 'w-full justify-start' })}
        >
          <navItem.icon aria-hidden />
          {navItem.label}
        </Link>
      ))}
    </DrawerGroup>
  );
}

function DrawerThemeGroup() {
  const { theme, setTheme } = useTheme();

  return (
    <DrawerGroup label="화면 모드">
      {THEME_OPTIONS.map((themeOption) => {
        const isSelected = themeOption.value === theme;

        return (
          <Button
            key={themeOption.value}
            variant="ghost"
            className="w-full justify-start"
            aria-pressed={isSelected}
            onClick={() => setTheme(themeOption.value)}
          >
            <themeOption.icon aria-hidden />
            {themeOption.label}
            {isSelected && <Check aria-hidden className="ml-auto" />}
          </Button>
        );
      })}
    </DrawerGroup>
  );
}

type DrawerAccountGroupProps = {
  accountItems: AccountMenuItem[];
  onSelect: () => void;
};

function DrawerAccountGroup({ accountItems, onSelect }: DrawerAccountGroupProps) {
  return (
    <DrawerGroup label="계정">
      {accountItems.map((accountItem) => (
        <Button
          key={accountItem.label}
          variant="ghost"
          className="w-full justify-start"
          onClick={() => {
            onSelect();
            accountItem.onSelect();
          }}
        >
          <accountItem.icon aria-hidden />
          {accountItem.label}
        </Button>
      ))}
    </DrawerGroup>
  );
}
