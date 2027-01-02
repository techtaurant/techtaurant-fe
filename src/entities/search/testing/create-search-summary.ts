import type { SearchSummaryResponse } from '@/shared/api/generated';

type ResultGroups = Pick<
  SearchSummaryResponse,
  'posts' | 'links' | 'rooms' | 'bestMatchType' | 'organizations' | 'users'
>;

const EMPTY_GROUP = { totalCount: 0, content: [] };

export const createSearchSummary = (groups: Partial<ResultGroups> = {}): SearchSummaryResponse => {
  return {
    posts: EMPTY_GROUP,
    messages: EMPTY_GROUP,
    links: EMPTY_GROUP,
    rooms: EMPTY_GROUP,
    organizations: EMPTY_GROUP,
    users: EMPTY_GROUP,
    ...groups,
  };
};
