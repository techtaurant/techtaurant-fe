import { createSearchSummary } from '@/entities/search/testing/create-search-summary';
import { countSearchResults, findTabWithMostResults, parseSearchTab } from '@/views/search/model/search-tabs';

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
      messages: { totalCount: 3, content: [] },
      links: { totalCount: 7, content: [] },
    };

    expect(countSearchResults(summary)).toEqual({ all: 13, posts: 5, links: 7, rooms: 0, orgs: 1, people: 0 });
  });
});

describe('findTabWithMostResults', () => {
  it('결과가 가장 많은 종류이고, 수가 같으면 칩 순서에서 앞선 종류이며, 모두 0이면 없다', () => {
    const more = { links: 0, rooms: 0 };
    expect(findTabWithMostResults({ ...more, all: 4, posts: 2, orgs: 0, people: 2 })?.id).toBe('posts');
    expect(findTabWithMostResults({ ...more, all: 3, posts: 1, orgs: 0, people: 2 })?.id).toBe('people');
    expect(findTabWithMostResults({ ...more, all: 0, posts: 0, orgs: 0, people: 0 })).toBeUndefined();
  });
});
