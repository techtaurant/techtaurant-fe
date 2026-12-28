'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { MouseEventHandler, ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';
import { isNavPathActive } from '@/widgets/app-shell/lib/is-nav-path-active';

type Props = {
  href: string;
  children: ReactNode;
  onClick?: MouseEventHandler<HTMLAnchorElement>;
};

export function BottomNavigationLink({ children, href, onClick }: Props) {
  const pathname = usePathname();
  const isActive = isNavPathActive(href, pathname);

  return (
    <Link
      href={href}
      aria-current={isActive ? 'page' : undefined}
      onClick={onClick}
      className={cn(
        'flex min-h-14 min-w-14 flex-col items-center justify-center gap-1 text-xs font-medium transition-colors',
        isActive ? 'text-foreground' : 'text-muted-foreground hover:text-foreground',
      )}
    >
      {children}
    </Link>
  );
}
