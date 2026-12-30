import { parseSearchTab } from '@/views/search/model/search-tabs';

describe('parseSearchTab', () => {
  it('주소의 tab이 아는 값이면 그 탭이고, 없거나 모르는 값이면 전체다', () => {
    expect(parseSearchTab('orgs')).toBe('orgs');
    expect(parseSearchTab(null)).toBe('all');
    expect(parseSearchTab('organizations')).toBe('all');
  });
});
