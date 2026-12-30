import { createSearchSummary } from '@/entities/search/testing/create-search-summary';
import { countSearchResults, parseSearchTab } from '@/views/search/model/search-tabs';

describe('parseSearchTab', () => {
  it('주소의 tab이 아는 값이면 그 탭이고, 없거나 모르는 값이면 전체다', () => {
    expect(parseSearchTab('orgs')).toBe('orgs');
    expect(parseSearchTab(null)).toBe('all');
    expect(parseSearchTab('organizations')).toBe('all');
  });
});

describe('countSearchResults', () => {
  it('전체는 화면에 탭이 있는 종류만 더하고, 탭이 없는 종류가 응답에 더 있어도 세지 않는다', () => {
    const summary = {
      ...createSearchSummary({
        posts: { totalCount: 5, content: [] },
        organizations: { totalCount: 1, content: [] },
      }),
      links: { totalCount: 7, content: [] },
    };

    expect(countSearchResults(summary)).toEqual({ all: 6, posts: 5, orgs: 1, people: 0 });
  });
});
