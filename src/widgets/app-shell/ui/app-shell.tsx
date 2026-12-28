import type { ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';
import { BottomNavigation } from '@/widgets/app-shell/ui/bottom-navigation';
import { Header } from '@/widgets/app-shell/ui/header';

type Props = {
  children: ReactNode;
};

export function AppShell({ children }: Props) {
  return (
    <>
      <Header />
      <main>
        <div
          data-testid="app-shell-content"
          className={cn('pt-app-header flex min-h-screen flex-col pb-16', 'md:pb-0')}
        >
          {children}
        </div>
      </main>
      <BottomNavigation />
    </>
  );
}
