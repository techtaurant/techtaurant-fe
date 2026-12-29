'use client';

import { useCallback, useEffect, useRef } from 'react';

import { IS_SERVER } from '@/shared/config';

type Params = {
  onEnter?: () => Promise<void> | void;
  onLeave?: () => Promise<void> | void;
  threshold?: number;
};

export const useIntersectionObserver = ({ onEnter, onLeave, threshold = 0.2 }: Params) => {
  const observerRef = useRef<IntersectionObserver | null>(null);
  const onEnterRef = useRef(onEnter);
  const onLeaveRef = useRef(onLeave);

  // 최신 onEnter, onLeave 유지 (callback ref)
  useEffect(() => {
    onEnterRef.current = onEnter;
    onLeaveRef.current = onLeave;
  }, [onEnter, onLeave]);

  useEffect(() => {
    if (IS_SERVER) return;

    const observer = new IntersectionObserver(
      ([{ isIntersecting }]) => {
        const callbackFn = isIntersecting ? onEnterRef.current : onLeaveRef.current;
        callbackFn?.();
      },
      { threshold },
    );

    observerRef.current = observer;

    return () => {
      observer.disconnect();
      observerRef.current = null;
    };
  }, [threshold]);

  // 다시 그릴 때마다 함수가 바뀌면 지켜보기를 새로 시작하고, 요소가 보이는 동안 들어왔다는 알림이 되풀이된다.
  const observe = useCallback((element: Element | undefined) => {
    if (!element) return;
    observerRef.current?.observe(element);
  }, []);

  const unobserve = useCallback((element: Element | undefined) => {
    if (!element) return;
    observerRef.current?.unobserve(element);
  }, []);

  return { observe, unobserve };
};
