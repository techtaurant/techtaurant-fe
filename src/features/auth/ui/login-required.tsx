'use client';

import type { ReactNode } from 'react';

import { useGetMe } from '@/entities/user';
import { LoginButton } from '@/features/auth/ui/login-button';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from '@/shared/ui/empty';
import { Skeleton } from '@/shared/ui/skeleton';

const TITLE = '로그인이 필요해요';
const DESCRIPTION = '로그인하면 이 화면을 이어서 볼 수 있어요.';
const PENDING_LABEL = '로그인 상태를 확인하는 중입니다.';

type Props = {
  children: ReactNode;
};

export function LoginRequired({ children }: Props) {
  const { data: me, isFetched } = useGetMe();

  // 로그인하지 않은 사람은 다시 조회할 때마다 isPending이 되므로, 안내가 깜빡이지 않게 첫 응답 전인지만 본다.
  if (!isFetched) {
    return (
      <Empty role="status">
        <EmptyHeader>
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-5 w-64" />
        </EmptyHeader>
        <EmptyContent>
          <Skeleton className="h-9 w-24" />
        </EmptyContent>
        <span className="sr-only">{PENDING_LABEL}</span>
      </Empty>
    );
  }

  // 재조회가 401로 실패해도 남아 있는 me를 믿는다. 이때 안내로 바꾸면 글쓰기 화면에서 쓰던 글이 사라진다.
  if (!me) return <LoginPrompt />;

  return children;
}

export function LoginPrompt({ heading: Heading = 'h1' }: { heading?: 'h1' | 'h3' }) {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyTitle>
          <Heading>{TITLE}</Heading>
        </EmptyTitle>
        <EmptyDescription>{DESCRIPTION}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <LoginButton />
      </EmptyContent>
    </Empty>
  );
}
