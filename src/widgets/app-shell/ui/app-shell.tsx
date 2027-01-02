'use client';

import { type ReactNode, useState } from 'react';

import { ProfileEditDialog } from '@/features/profile-edit';
import { cn } from '@/shared/lib/cn';
import { SidebarInset, SidebarProvider } from '@/shared/ui/sidebar';
import { useResetOrganizationQueries } from '@/widgets/app-shell/model/use-reset-organization-queries';
import { useSidebarOpen } from '@/widgets/app-shell/model/use-sidebar-open';
import { useUnreadKinds } from '@/widgets/app-shell/model/use-unread-kinds';
import { AppSidebar } from '@/widgets/app-shell/ui/app-sidebar';
import { MobileAppBar } from '@/widgets/app-shell/ui/mobile-app-bar';
import { MobileTabBar } from '@/widgets/app-shell/ui/mobile-tab-bar';

type Props = {
  children: ReactNode;
};

export function AppShell({ children }: Props) {
  useResetOrganizationQueries();
  const { isSidebarOpen, setIsSidebarOpen } = useSidebarOpen();
  const { unreadKinds, joinedRooms, isLibraryReady } = useUnreadKinds();
  const [isProfileEditDialogOpen, setIsProfileEditDialogOpen] = useState(false);
  const openProfileEditDialog = () => setIsProfileEditDialogOpen(true);

  return (
    <div className={cn('bg-background px-safe-area', 'md:bg-canvas')}>
      <SidebarProvider open={isSidebarOpen} onOpenChange={setIsSidebarOpen} className={cn('flex-col', 'md:flex-row')}>
        <AppSidebar
          isLibraryReady={isLibraryReady}
          joinedRooms={joinedRooms}
          unreadKinds={unreadKinds}
          onProfileEditOpen={openProfileEditDialog}
        />
        <MobileAppBar onProfileEditOpen={openProfileEditDialog} />
        <SidebarInset>
          {/* 본문 안에서 z-index를 쓰는 요소가 앱바와 하단 탭 위로 올라오지 않게 isolate로 가둔다. */}
          <div
            data-testid="app-shell-content"
            className={cn('pb-above-tab-bar isolate flex flex-1 flex-col', 'md:pb-0')}
          >
            {children}
          </div>
        </SidebarInset>
        <MobileTabBar unreadKinds={unreadKinds} />
      </SidebarProvider>
      {/* 메뉴는 화면을 옮기거나 폭이 바뀌면 사라지므로, 쓰던 값과 저장 결과를 잃지 않게 셸에 둔다. */}
      <ProfileEditDialog open={isProfileEditDialogOpen} onOpenChange={setIsProfileEditDialogOpen} />
    </div>
  );
}
