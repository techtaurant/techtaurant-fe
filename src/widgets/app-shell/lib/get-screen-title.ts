import { getMobileTabItems } from '@/widgets/app-shell/config/navigation';
import { isNavPathActive } from '@/widgets/app-shell/lib/is-nav-path-active';

// 하단 탭에 없는 화면(글, 다른 사람의 프로필, 없는 주소)은 undefined다.
export const getScreenTitle = (pathname: string, myUserId?: string): string | undefined =>
  getMobileTabItems(myUserId).find(({ href }) => isNavPathActive(href, pathname))?.label;
