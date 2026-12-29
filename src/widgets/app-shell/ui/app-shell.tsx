'use client';

import type { ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';
import { SidebarInset, SidebarProvider } from '@/shared/ui/sidebar';
import { useSidebarOpen } from '@/widgets/app-shell/model/use-sidebar-open';
import { useUnreadKinds } from '@/widgets/app-shell/model/use-unread-kinds';
import { AppSidebar } from '@/widgets/app-shell/ui/app-sidebar';
import { Header } from '@/widgets/app-shell/ui/header';
import { MobileTabBar } from '@/widgets/app-shell/ui/mobile-tab-bar';

type Props = {
  children: ReactNode;
};

export function AppShell({ children }: Props) {
  const { isSidebarOpen, setIsSidebarOpen } = useSidebarOpen();
  const unreadKinds = useUnreadKinds();

  return (
    <div className={cn('bg-background', 'md:bg-canvas')}>
      <SidebarProvider open={isSidebarOpen} onOpenChange={setIsSidebarOpen}>
        <AppSidebar unreadKinds={unreadKinds} />
        <SidebarInset>
          <div className="md:hidden">
            <Header />
          </div>
          {/* 본문 안에서 z-index를 쓰는 요소가 하단 탭 위로 올라오지 않게 isolate로 가둔다. */}
          <div
            data-testid="app-shell-content"
            className={cn('pt-app-header pb-above-tab-bar isolate flex flex-1 flex-col', 'md:pb-0')}
          >
            {children}
          </div>
        </SidebarInset>
        <MobileTabBar unreadKinds={unreadKinds} />
      </SidebarProvider>
    </div>
  );
}
