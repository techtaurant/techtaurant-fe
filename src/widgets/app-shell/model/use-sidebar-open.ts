import { useState, useSyncExternalStore } from 'react';

const EXPANDED_SIDEBAR_QUERY = '(min-width: 1280px)';

const subscribe = (onChange: () => void) => {
  const media = window.matchMedia(EXPANDED_SIDEBAR_QUERY);
  media.addEventListener('change', onChange);

  return () => media.removeEventListener('change', onChange);
};

const getSnapshot = () => window.matchMedia(EXPANDED_SIDEBAR_QUERY).matches;

// 서버는 화면 폭을 모르므로 펼친 모양으로 그린다.
const getServerSnapshot = () => true;

// 사용자가 접거나 펼친 상태는 1280px로 나눈 두 폭 구간이 따로 기억한다.
export const useSidebarOpen = () => {
  const isWideScreen = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const [isOpenOnWideScreen, setIsOpenOnWideScreen] = useState(true);
  const [isOpenOnNarrowScreen, setIsOpenOnNarrowScreen] = useState(false);

  return isWideScreen
    ? { isSidebarOpen: isOpenOnWideScreen, setIsSidebarOpen: setIsOpenOnWideScreen }
    : { isSidebarOpen: isOpenOnNarrowScreen, setIsSidebarOpen: setIsOpenOnNarrowScreen };
};
