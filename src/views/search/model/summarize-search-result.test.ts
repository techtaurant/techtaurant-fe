import { createSearchOrganization } from '@/entities/search/testing/create-search-organization';
import { createSearchPost } from '@/entities/search/testing/create-search-post';
import { createSearchSummary } from '@/entities/search/testing/create-search-summary';
import { createSearchUser } from '@/entities/search/testing/create-search-user';
import type { SearchSummaryResponse } from '@/shared/api/generated';
import { findBestSearchResult } from '@/views/search/model/summarize-search-result';

const posts = { totalCount: 1, content: [createSearchPost()] };
const organizations = {
  totalCount: 2,
  content: [createSearchOrganization(), createSearchOrganization({ id: 'second' })],
};
const users = { totalCount: 1, content: [createSearchUser()] };

// BE는 결과가 없으면 null을 보내고, 화면보다 먼저 새 종류를 보낼 수 있다.
const findBestOf = (bestMatchType: string | null, groups = { posts, organizations, users }) => {
  const summary = { ...createSearchSummary(groups), bestMatchType } as SearchSummaryResponse;
  const bestResult = findBestSearchResult(summary);

  return bestResult && [bestResult.tab.label, bestResult.result.id];
};

describe('findBestSearchResult', () => {
  it('서버가 알린 종류 묶음의 첫 항목이고, 결과가 없거나 화면이 모르는 종류면 없다', () => {
    expect(findBestOf('ORGANIZATION')).toEqual(['조직', createSearchOrganization().id]);
    expect(findBestOf('POST')).toEqual(['글', createSearchPost().id]);
    expect(findBestOf('USER')).toEqual(['사람', createSearchUser().user.id]);
    expect(findBestOf(null)).toBeUndefined();
    expect(findBestOf('PODCAST')).toBeUndefined();
    // 지운 글은 받아 둔 묶음에서 먼저 빠지므로 알린 종류가 비어 있을 수 있다.
    expect(findBestOf('POST', { posts: { totalCount: 0, content: [] }, organizations, users })).toBeUndefined();
  });
});
