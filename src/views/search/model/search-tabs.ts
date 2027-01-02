import type { SearchSummaryResponse } from '@/shared/api/generated';

export const ALL_TAB = 'all';

// 화면에 보이는 순서다. id는 주소의 tab에 적는 값이고, summaryField는 묶음 응답에서 그 종류가 담긴 필드다.
// resultType은 서버가 가장 잘 맞는 종류를 알리는 값이다.
export const RESULT_TABS = [
  { id: 'posts', label: '글', summaryField: 'posts', resultType: 'POST' },
  { id: 'links', label: '링크', summaryField: 'links', resultType: 'LINK' },
  { id: 'rooms', label: '방', summaryField: 'rooms', resultType: 'ROOM' },
  { id: 'orgs', label: '조직', summaryField: 'organizations', resultType: 'ORGANIZATION' },
  { id: 'people', label: '사람', summaryField: 'users', resultType: 'USER' },
] as const;

export const SEARCH_TABS = [{ id: ALL_TAB, label: '전체' }, ...RESULT_TABS] as const;

export const RESULT_TYPE_LABELS = RESULT_TABS.map(({ label }) => label).join(', ');

export type SearchResultTab = (typeof RESULT_TABS)[number];
export type ResultTabId = SearchResultTab['id'];
export type SearchTabId = typeof ALL_TAB | ResultTabId;

export const parseSearchTab = (tab: string | null): SearchTabId => {
  return RESULT_TABS.find(({ id }) => id === tab)?.id ?? ALL_TAB;
};

// 전체는 화면에 탭이 있는 종류만 더한다. 응답에 다른 종류가 먼저 담겨도 볼 수 없는 결과는 세지 않는다.
export const countSearchResults = (summary: SearchSummaryResponse): Record<SearchTabId, number> => {
  const resultCounts = RESULT_TABS.map(({ id, summaryField }) => [id, summary[summaryField].totalCount] as const);
  const totalCount = resultCounts.reduce((total, [, count]) => total + count, 0);

  return Object.fromEntries([[ALL_TAB, totalCount], ...resultCounts]) as Record<SearchTabId, number>;
};

export const findTabWithMostResults = (resultCounts: Record<SearchTabId, number>): SearchResultTab | undefined => {
  // 정렬은 수가 같은 것의 순서를 지키므로 칩 순서에서 앞선 종류가 남는다.
  const foundTabs = RESULT_TABS.filter(({ id }) => resultCounts[id] > 0);
  return foundTabs.sort((first, second) => resultCounts[second.id] - resultCounts[first.id])[0];
};
