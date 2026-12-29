import { Bell, FileText, House, type LucideIcon, Search, SquarePen, UserRound } from 'lucide-react';

import {
  ACTIVITY_PATH,
  DRAFT_LIST_PATH,
  getProfilePath,
  HOME_PATH,
  POST_LIST_PATH,
  SEARCH_PATH,
  WRITE_PATH,
} from '@/shared/config/navigation';

// 안 읽은 것이 있으면 점을 붙이는 메뉴다.
export type UnreadKind = 'activity';

export type ShellNavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  isLoginRequired?: boolean;
  unreadKind?: UnreadKind;
};

// 로그인해야 나타나는 메뉴를 뒤에 두어, 로그인 확인이 끝나도 앞 메뉴의 자리가 밀리지 않게 한다.
export const SIDEBAR_NAV_ITEMS: ShellNavItem[] = [
  { label: '홈', href: HOME_PATH, icon: House },
  { label: '검색', href: SEARCH_PATH, icon: Search },
  { label: '활동', href: ACTIVITY_PATH, icon: Bell, isLoginRequired: true, unreadKind: 'activity' },
  { label: '글쓰기', href: WRITE_PATH, icon: SquarePen, isLoginRequired: true },
];

export const MOBILE_TAB_ITEMS: ShellNavItem[] = [
  { label: '게시글', href: POST_LIST_PATH, icon: FileText },
  { label: '검색', href: SEARCH_PATH, icon: Search },
  { label: '글쓰기', href: WRITE_PATH, icon: SquarePen, isLoginRequired: true },
];

// 내 프로필 주소에는 로그인한 사람의 id가 들어가므로 상수로 둘 수 없다.
export const getMyProfileTabItem = (userId: string): ShellNavItem => ({
  label: '내 글',
  href: getProfilePath(userId),
  icon: UserRound,
});

export const getProfileMenuContentItems = (userId: string): ShellNavItem[] => [
  { label: '내 프로필', href: getProfilePath(userId), icon: UserRound },
  { label: '임시 저장 글', href: DRAFT_LIST_PATH, icon: FileText },
];

// 화면을 만드는 이슈가 한 줄씩 더한다. 비어 있는 동안에는 "도구" 묶음을 그리지 않는다.
export const PROFILE_MENU_TOOL_ITEMS: ShellNavItem[] = [];
