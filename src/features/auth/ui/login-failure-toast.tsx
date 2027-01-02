'use client';

import { useEffect } from 'react';

import { toast } from '@/shared/ui/toast';

const LOGIN_FAILED_STATUS = '4003';
const LOGIN_FAILED_MESSAGE = '로그인하지 못했어요. 잠시 후 다시 시도해 주세요.';

export function LoginFailureToast() {
  useEffect(() => {
    // Next 라우터는 이 effect보다 늦게 replaceState를 감싼다. 그 전에 지우면 useSearchParams에 값이 남아
    // 필터를 바꿀 때 주소로 되돌아오므로, 라우터가 준비된 다음 차례로 미룬다.
    const timer = setTimeout(() => {
      const url = new URL(window.location.href);
      if (url.searchParams.get('error') !== LOGIN_FAILED_STATUS) return;

      url.searchParams.delete('error');
      url.searchParams.delete('message');
      window.history.replaceState(null, '', url);
      toast.error(LOGIN_FAILED_MESSAGE);
    });

    return () => clearTimeout(timer);
  }, []);

  return null;
}
