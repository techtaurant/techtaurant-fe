'use client';

import type { ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';
import { SidebarInset, SidebarProvider } from '@/shared/ui/sidebar';
import { useSidebarOpen } from '@/widgets/app-shell/model/use-sidebar-open';
import { useUnreadKinds } from '@/widgets/app-shell/model/use-unread-kinds';
import { AppSidebar } from '@/widgets/app-shell/ui/app-sidebar';
import { BottomNavigation } from '@/widgets/app-shell/ui/bottom-navigation';
import { Header } from '@/widgets/app-shell/ui/header';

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
          <div data-testid="app-shell-content" className={cn('pt-app-header flex flex-1 flex-col pb-16', 'md:pb-0')}>
            {children}
          </div>
        </SidebarInset>
        <BottomNavigation />
      </SidebarProvider>
    </div>
  );
}
