'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Suspense } from 'react';

import { PostSearchForm } from '@/features/post-search';
import { cn } from '@/shared/lib/cn';
import { AuthSection } from '@/widgets/app-shell/ui/auth-section';

export function Header() {
  const pathname = usePathname();

  return (
    <header className="bg-background border-border h-app-header fixed top-0 z-50 flex w-full items-center border-b">
      <div className={cn('mx-auto flex w-full max-w-350 items-center justify-between px-4', 'md:px-6')}>
        <Link
          href="/"
          className={cn(
            'font-brand text-foreground cursor-pointer text-lg font-bold tracking-tight transition-opacity duration-200',
            'hover:opacity-80 md:text-2xl',
          )}
        >
          Techtaurant
        </Link>
        {/* 헤더는 화면을 옮겨도 남으므로 검색칸만 새로 만들어 앞 화면에서 쓰던 글자를 비운다. */}
        <Suspense>
          <PostSearchForm key={pathname} variant="header" />
        </Suspense>
        <AuthSection />
      </div>
    </header>
  );
}
