import { HOME_PATH, POST_LIST_PATH } from '@/shared/config/navigation';

// 홈은 홈 화면에서만, 나머지 메뉴는 그 아래 주소에서도 현재 메뉴로 본다.
export const isNavPathActive = (href: string, pathname: string) => {
  if (href === HOME_PATH) return pathname === HOME_PATH || pathname === POST_LIST_PATH;

  return pathname === href || pathname.startsWith(`${href}/`);
};
