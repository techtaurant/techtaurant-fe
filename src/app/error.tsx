'use client';

import { useRouter } from 'next/navigation';
import { startTransition } from 'react';

import { LoadErrorState } from '@/shared/ui/load-error-state';

const TITLE = '화면을 불러오지 못했어요.';

type Props = {
  reset: () => void;
};

export default function ErrorPage({ reset }: Props) {
  const router = useRouter();

  const requestScreenAgain = () => {
    // 새 화면이 오기 전에 reset만 먼저 적용되면 실패한 화면을 다시 그리므로 한 전환으로 묶는다.
    startTransition(() => {
      router.refresh();
      reset();
    });
  };

  return (
    <main className="flex min-h-dvh flex-col">
      <LoadErrorState title={TITLE} onRetry={requestScreenAgain} />
    </main>
  );
}
