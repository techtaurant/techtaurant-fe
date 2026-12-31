import { AGENTS_ITEM, getMobileTabItems } from '@/widgets/app-shell/config/navigation';
import { isNavPathActive } from '@/widgets/app-shell/lib/is-nav-path-active';

// 에이전트와 토큰은 내 메뉴에서 열고 하단 탭에는 두지 않는다.
export const getScreenTitle = (pathname: string, myUserId?: string): string | undefined =>
  [...getMobileTabItems(myUserId), AGENTS_ITEM].find(({ href }) => isNavPathActive(href, pathname))?.label;
