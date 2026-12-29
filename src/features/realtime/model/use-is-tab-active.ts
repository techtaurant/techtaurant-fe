'use client';

import { useSyncExternalStore } from 'react';

const HIDDEN_TIME_LIMIT = 60 * 1000;

let isTabActive = true;

const subscribe = (onChange: () => void) => {
  let hiddenTimer: ReturnType<typeof setTimeout>;

  const updateTabActive = (isActive: boolean) => {
    isTabActive = isActive;
    onChange();
  };

  const handleVisibilityChange = () => {
    clearTimeout(hiddenTimer);

    if (document.visibilityState === 'hidden') {
      hiddenTimer = setTimeout(() => updateTabActive(false), HIDDEN_TIME_LIMIT);
    } else {
      updateTabActive(true);
    }
  };

  // 가려진 채로 열린 탭도 60초 뒤에 닫히도록 지금 상태부터 확인한다.
  handleVisibilityChange();
  document.addEventListener('visibilitychange', handleVisibilityChange);

  return () => {
    clearTimeout(hiddenTimer);
    document.removeEventListener('visibilitychange', handleVisibilityChange);
  };
};

const getSnapshot = () => {
  return isTabActive;
};

const getServerSnapshot = () => {
  return true;
};

export const useIsTabActive = () => {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
};
