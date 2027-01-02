import {
  Bell,
  Bot,
  Building2,
  FileText,
  House,
  type LucideIcon,
  MessagesSquare,
  Search,
  SquarePen,
  UserRound,
} from 'lucide-react';

import {
  ACTIVITY_PATH,
  AGENTS_PATH,
  DRAFT_LIST_PATH,
  getProfilePath,
  HOME_PATH,
  ORGANIZATION_CREATE_PATH,
  ROOMS_PATH,
  SEARCH_PATH,
  WRITE_PATH,
} from '@/shared/config/navigation';

// 안 읽은 것이 있으면 점을 붙이는 메뉴다.
export type UnreadKind = 'activity' | 'rooms';

export type ShellNavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  isLoginRequired?: boolean;
  unreadKind?: UnreadKind;
};

export const AGENTS_ITEM: ShellNavItem = {
  label: '에이전트와 토큰',
  href: AGENTS_PATH,
  icon: Bot,
  isLoginRequired: true,
};

// 로그인해야 나타나는 메뉴를 뒤에 두어, 로그인 확인이 끝나도 앞 메뉴의 자리가 밀리지 않게 한다.
export const SIDEBAR_NAV_ITEMS: ShellNavItem[] = [
  { label: '홈', href: HOME_PATH, icon: House },
  { label: '검색', href: SEARCH_PATH, icon: Search },
  { label: '방', href: ROOMS_PATH, icon: MessagesSquare, unreadKind: 'rooms' },
  { label: '활동', href: ACTIVITY_PATH, icon: Bell, isLoginRequired: true, unreadKind: 'activity' },
  AGENTS_ITEM,
  { label: '글쓰기', href: WRITE_PATH, icon: SquarePen, isLoginRequired: true },
];

const MOBILE_TAB_ITEMS: ShellNavItem[] = [
  { label: '홈', href: HOME_PATH, icon: House },
  { label: '검색', href: SEARCH_PATH, icon: Search },
  { label: '방', href: ROOMS_PATH, icon: MessagesSquare, unreadKind: 'rooms' },
  { label: '글쓰기', href: WRITE_PATH, icon: SquarePen, isLoginRequired: true },
  { label: '활동', href: ACTIVITY_PATH, icon: Bell, isLoginRequired: true, unreadKind: 'activity' },
];

export const PROFILE_TAB = { label: '프로필', icon: UserRound };

// 내 프로필 주소에는 로그인한 사람의 id가 들어가므로, 내 id를 알 때만 "프로필"이 있다.
export const getMobileTabItems = (myUserId?: string): ShellNavItem[] =>
  myUserId ? [...MOBILE_TAB_ITEMS, { ...PROFILE_TAB, href: getProfilePath(myUserId) }] : MOBILE_TAB_ITEMS;

export const getProfileMenuContentItems = (userId: string): ShellNavItem[] => [
  { label: '내 프로필', href: getProfilePath(userId), icon: UserRound },
  { label: '임시 저장 글', href: DRAFT_LIST_PATH, icon: FileText },
];

export const PROFILE_MENU_TOOL_ITEMS: ShellNavItem[] = [
  { label: '조직 만들기', href: ORGANIZATION_CREATE_PATH, icon: Building2 },
  AGENTS_ITEM,
];
