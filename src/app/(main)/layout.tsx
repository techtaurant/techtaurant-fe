import type { ReactNode } from 'react';

import { AppShell } from '@/widgets/app-shell';

type Props = {
  children: ReactNode;
};

export default function MainLayout({ children }: Props) {
  return <AppShell>{children}</AppShell>;
}
