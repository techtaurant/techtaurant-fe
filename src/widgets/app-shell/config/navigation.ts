import { FileText, type LucideIcon, Search, SquarePen, UserRound } from 'lucide-react';

import { getProfilePath, POST_LIST_PATH, SEARCH_PATH, WRITE_PATH } from '@/shared/config/navigation';

export type ShellNavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  isLoginRequired?: boolean;
};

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
