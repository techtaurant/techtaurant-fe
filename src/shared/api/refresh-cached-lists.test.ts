import { QueryClient } from '@tanstack/react-query';

import {
  getGetMyPostsApiQueryKey,
  getGetOrganizationPostsApiInfiniteQueryKey,
  getGetPostDetailApiQueryKey,
  getGetPostLinesApiQueryKey,
  getGetPostsApiInfiniteQueryKey,
  getGetSearchOrganizationsApiInfiniteQueryKey,
  getGetSearchPostsApiInfiniteQueryKey,
  getGetSearchUsersApiInfiniteQueryKey,
  getGetSeriesDetailApiQueryKey,
  getGetUserProfileApiQueryKey,
  getSearchByNameApiQueryKey,
} from '@/shared/api/generated';
import { refreshCachedBlockFilteredLists, refreshCachedPostLists } from '@/shared/api/refresh-cached-lists';

const findRefreshedKeys = async (
  refresh: (queryClient: QueryClient) => Promise<void>,
  queryKeys: (readonly unknown[])[],
) => {
  const queryClient = new QueryClient();
  queryKeys.forEach((queryKey) => queryClient.setQueryData(queryKey, {}));

  await refresh(queryClient);

  return queryKeys.filter((queryKey) => queryClient.getQueryState(queryKey)?.isInvalidated);
};

const POST_LIST_KEYS = [
  getGetPostsApiInfiniteQueryKey(),
  getGetPostsApiInfiniteQueryKey({ sort: 'LATEST' }),
  // 카테고리의 글 목록은 글 목록의 키 뒤에 고른 카테고리를 덧붙인다.
  [...getGetPostsApiInfiniteQueryKey({ sort: 'LATEST' }), 'categories', ['category-id']],
  getGetSearchPostsApiInfiniteQueryKey({ keyword: '인덱스' }),
  getGetOrganizationPostsApiInfiniteQueryKey('organization-id'),
  getGetSeriesDetailApiQueryKey('series-id'),
];

// 글은 아니지만 서버가 차단한 사람을 빼고 주는 목록이다.
const USER_SEARCH_KEYS = [getGetSearchUsersApiInfiniteQueryKey({ keyword: '김' })];

// 조직 검색은 글이 바뀌거나 누구를 차단해도 담긴 것이 같다.
const ORGANIZATION_SEARCH_KEYS = [getGetSearchOrganizationsApiInfiniteQueryKey({ keyword: '길드' })];

const SINGLE_ITEM_KEYS = [
  getGetPostDetailApiQueryKey('post-id'),
  getGetPostLinesApiQueryKey('post-id'),
  getGetMyPostsApiQueryKey(),
  getGetUserProfileApiQueryKey('user-id'),
];

describe('글이 담긴 목록 다시 읽기', () => {
  it('글이 담긴 목록을 조건과 상관없이 모두 다시 읽게 한다', async () => {
    expect(await findRefreshedKeys(refreshCachedPostLists, POST_LIST_KEYS)).toEqual(POST_LIST_KEYS);
  });

  it('글 한 편, 임시저장한 글, 프로필, 사람 검색, 조직 검색은 다시 읽지 않는다', async () => {
    const otherKeys = [
      ...SINGLE_ITEM_KEYS,
      ...USER_SEARCH_KEYS,
      ...ORGANIZATION_SEARCH_KEYS,
      getSearchByNameApiQueryKey({ name: '김' }),
    ];

    expect(await findRefreshedKeys(refreshCachedPostLists, otherKeys)).toEqual([]);
  });
});

describe('차단한 사람이 빠지는 목록 다시 읽기', () => {
  it('글이 담긴 목록을 모두 다시 읽게 한다', async () => {
    expect(await findRefreshedKeys(refreshCachedBlockFilteredLists, POST_LIST_KEYS)).toEqual(POST_LIST_KEYS);
  });

  it('차단한 사람이 남지 않게 사람 검색 결과도 다시 읽게 한다', async () => {
    expect(await findRefreshedKeys(refreshCachedBlockFilteredLists, USER_SEARCH_KEYS)).toEqual(USER_SEARCH_KEYS);
  });

  it('글 한 편, 임시저장한 글, 프로필, 조직 검색은 다시 읽지 않는다', async () => {
    const otherKeys = [...SINGLE_ITEM_KEYS, ...ORGANIZATION_SEARCH_KEYS];

    expect(await findRefreshedKeys(refreshCachedBlockFilteredLists, otherKeys)).toEqual([]);
  });
});
