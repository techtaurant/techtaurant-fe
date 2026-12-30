export const ALL_TAB = 'all';

// 화면에 보이는 순서다. id는 주소의 tab에 적는 값이다.
export const RESULT_TABS = [
  { id: 'posts', label: '글' },
  { id: 'orgs', label: '조직' },
  { id: 'people', label: '사람' },
] as const;

export type ResultTabId = (typeof RESULT_TABS)[number]['id'];
export type SearchTabId = typeof ALL_TAB | ResultTabId;

export const parseSearchTab = (tab: string | null): SearchTabId => {
  return RESULT_TABS.find(({ id }) => id === tab)?.id ?? ALL_TAB;
};
