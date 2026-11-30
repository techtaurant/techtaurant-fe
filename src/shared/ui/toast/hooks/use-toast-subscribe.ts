'use client';

import { useEffect, useRef, useState } from 'react';

import { ToastSubject } from '@/shared/ui/toast/class/toast-subject';
import type { Toast } from '@/shared/ui/toast/types/toast-types';

export const useToastSubscribe = () => {
  const [toast, setToast] = useState<Toast | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
  };

  const dismissToast = () => {
    clearTimer();
    setToast(null);
  };

  useEffect(() => {
    const toastSubject = ToastSubject.getInstance();

    const toastObserver = (nextToast: Toast) => {
      clearTimer();
      setToast(nextToast);

      timerRef.current = setTimeout(() => {
        setToast(null);
      }, nextToast.options.duration);
    };

    toastSubject.subscribe(toastObserver);

    return () => {
      toastSubject.unsubscribe(toastObserver);
      clearTimer();
    };
  }, []);

  return { toast, dismissToast };
};
