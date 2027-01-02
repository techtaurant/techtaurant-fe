import { act, renderHook, waitFor } from '@testing-library/react';

import { getLinkLookupQueryKey, useGetLinkList, useGetLinkLookup } from '@/entities/link';
import {
  getPostListQueryKey,
  removeCachedPost,
  useGetOrganizationPostList,
  useGetPostList,
} from '@/entities/post-list';
import { createPostListItem } from '@/entities/post-list/testing/create-post-list-item';
import { getSearchPostListQueryKey, useGetSearchLinkList, useGetSearchPostList } from '@/entities/search';
import { useGetSeriesDetail } from '@/entities/series';
import { createSeriesDetail } from '@/entities/series/testing/create-series-detail';
import { ApiError } from '@/shared/api/api-error';
import {
  getGetLinkContentsApiQueryKey,
  getGetOrganizationPostsApiQueryKey,
  getGetSeriesDetailApiQueryKey,
  useGetOrganizationPostsApi,
} from '@/shared/api/generated';
import { getQueryClient, ReactQueryProvider } from '@/shared/api/react-query-provider';
import { refreshCachedBlockFilteredLists, refreshCachedPostLists } from '@/shared/api/refresh-cached-lists';

const client = getQueryClient();
const wrapper = ReactQueryProvider;
const originalFetch = global.fetch;
const request = jest.fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>();
const url = 'https://www.postgresql.org/docs/18/?utm_source=x#top';
const canonicalUrl = 'https://postgresql.org/docs/18';
const link = { id: 'docs', title: '문서', canonicalUrl };
const search = { keyword: '인덱스', size: 10 };
const latest = { size: 10 };

const response = (data: unknown, status = 200) =>
  ({
    ok: status === 200,
    status,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ status: status === 400 ? 6011 : status, message: '', data }),
  }) as Response;

const page = (...ids: string[]) => response({ content: ids.map((id) => ({ id })), nextCursor: null });
const urls = () => request.mock.calls.map(([input]) => new URL(String(input)));

beforeEach(() => {
  global.fetch = request;
});

afterEach(() => {
  global.fetch = originalFetch;
  request.mockReset();
  client.clear();
});

it('선택기를 열기 전에는 최신 링크와 두 검색을 읽지 않고 빈 주소도 보내지 않는다', async () => {
  request.mockResolvedValue(page('첫째', '둘째'));
  const { result, rerender } = renderHook(
    (enabled) => ({
      recent: useGetLinkList({ enabled, params: latest }),
      links: useGetSearchLinkList({ enabled, params: search }),
      posts: useGetSearchPostList({ enabled, params: search }),
      lookup: useGetLinkLookup(''),
    }),
    { initialProps: false, wrapper },
  );
  expect(request).not.toHaveBeenCalled();
  rerender(true);

  await waitFor(() => expect(result.current.posts.data).toEqual([{ id: '첫째' }, { id: '둘째' }]));
  expect(result.current.links.data).toEqual(result.current.posts.data);
  expect(result.current.recent.data).toEqual(result.current.posts.data);
  expect(urls().map(({ pathname, searchParams }) => [pathname, Object.fromEntries(searchParams)])).toEqual([
    ['/open-api/links', { size: '10' }],
    ['/open-api/search/links', { keyword: search.keyword, size: '10' }],
    ['/open-api/search/posts', { keyword: search.keyword, size: '10' }],
  ]);
});

it.each([{ canonicalUrl, link: null }, { canonicalUrl }])(
  '미등록 주소 %j도 정리된 주소를 남기고 원문 키로 다시 읽는다',
  async (data) => {
    request.mockResolvedValueOnce(response(data)).mockResolvedValueOnce(response({ canonicalUrl, link }));
    const first = renderHook(() => useGetLinkLookup(url), { wrapper });
    await waitFor(() => expect(first.result.current.data?.canonicalUrl).toBe(canonicalUrl));
    expect(first.result.current.data?.link ?? null).toBeNull();
    expect(first.result.current.data?.link).toBeUndefined();
    expect(urls().map((u) => [u.pathname, u.searchParams.get('url')])).toEqual([['/open-api/links/lookup', url]]);
    expect(client.getQueryData(getLinkLookupQueryKey(url))).toEqual({ status: 200, message: '', data });
    first.unmount();

    const second = renderHook(() => useGetLinkLookup(url), { wrapper });
    await waitFor(() => expect(second.result.current.data?.link).toEqual(link));
    expect(request).toHaveBeenCalledTimes(2);
  },
);

it('주소 확인 캐시를 모두 지워도 최신 링크가 남고 다른 주소의 확인 결과와 섞이지 않는다', async () => {
  request
    .mockResolvedValueOnce(response({ canonicalUrl, link }))
    .mockResolvedValueOnce(response({ canonicalUrl: 'https://b.example' }));
  const { result, unmount } = renderHook(() => [useGetLinkLookup(url), useGetLinkLookup('b.example')], { wrapper });
  await waitFor(() => expect(result.current[1].data?.canonicalUrl).toBe('https://b.example'));
  expect(result.current[0].data?.link).toEqual(link);
  unmount();
  const key = getGetLinkContentsApiQueryKey(latest);
  client.setQueryData(key, { data: { content: [link] } });
  client.removeQueries({ queryKey: getLinkLookupQueryKey() });
  expect(client.getQueryData(getLinkLookupQueryKey(url))).toBeUndefined();
  expect(client.getQueryData(getLinkLookupQueryKey('b.example'))).toBeUndefined();
  expect(client.getQueryData(key)).toBeDefined();
});

it('등록할 수 없는 주소의 오류와 코드를 호출자에게 전한다', async () => {
  request.mockResolvedValue(response(null, 400));
  const { result } = renderHook(() => useGetLinkLookup('mailto:a@example.org'), { wrapper });
  await waitFor(() => expect(result.current.error).toBeInstanceOf(ApiError));
  expect(result.current.error).toMatchObject({ httpStatus: 400, customStatusCode: 6011 });
});

it('링크 검색은 커서로 이어 읽고 중복 없이 서버 순서를 지킨다', async () => {
  request
    .mockResolvedValueOnce(response({ content: [{ id: 'b' }, { id: 'a' }], nextCursor: 'next' }))
    .mockResolvedValueOnce(page('a', 'c'));
  const { result } = renderHook(() => useGetSearchLinkList({ params: search }), { wrapper });
  await waitFor(() => expect(result.current.hasNextPage).toBe(true));
  await act(() => result.current.fetchNextPage());
  await waitFor(() => expect(result.current.data).toEqual([{ id: 'b' }, { id: 'a' }, { id: 'c' }]));
  expect(urls()[1].searchParams.get('cursor')).toBe('next');
  expect(result.current.hasNextPage).toBe(false);
});

it('검색어를 바꾸면 앞 결과는 임시로만 남고 늦게 온 다음 쪽은 섞이지 않는다', async () => {
  const late = Promise.withResolvers<Response>();
  const next = Promise.withResolvers<Response>();
  request
    .mockResolvedValueOnce(response({ content: [link], nextCursor: 'next' }))
    .mockReturnValueOnce(late.promise)
    .mockReturnValueOnce(next.promise);
  const { result, rerender } = renderHook((keyword) => useGetSearchLinkList({ params: { keyword, size: 10 } }), {
    initialProps: '문서',
    wrapper,
  });
  await waitFor(() => expect(result.current.hasNextPage).toBe(true));
  const pending = result.current.fetchNextPage();
  rerender('데이터');
  expect(result.current.isPlaceholderData).toBe(true);
  next.resolve(page('현재'));
  await waitFor(() => expect(result.current.data).toEqual([{ id: '현재' }]));
  await act(async () => {
    late.resolve(page('이전'));
    await pending;
  });
  expect(result.current.data).toEqual([{ id: '현재' }]);
  expect(urls()[2].searchParams.has('cursor')).toBe(false);
});

it('방 태그와 크기가 다른 최신 링크는 구분하고 다시 열면 검색과 최신 목록을 모두 갱신한다', async () => {
  request.mockResolvedValue(page('처음'));
  const { result, rerender } = renderHook(
    (enabled) => ({
      recent: useGetLinkList({ enabled, params: latest }),
      tagged: useGetLinkList({ enabled, params: { tag: 'SQL', size: 3 } }),
      links: useGetSearchLinkList({ enabled, params: search }),
    }),
    { initialProps: true, wrapper },
  );
  await waitFor(() => expect(result.current.links.data).toEqual([{ id: '처음' }]));
  expect(client.getQueryData(getGetLinkContentsApiQueryKey(latest))).toBeDefined();
  expect(client.getQueryData(getGetLinkContentsApiQueryKey({ tag: 'SQL', size: 3 }))).toBeDefined();
  expect(request).toHaveBeenCalledTimes(3);
  rerender(false);
  await act(() => refreshCachedBlockFilteredLists(client));
  await act(() => refreshCachedPostLists(client));
  expect(request).toHaveBeenCalledTimes(3);

  request.mockResolvedValue(page('변경'));
  rerender(true);
  await waitFor(() => {
    for (const query of Object.values(result.current)) expect(query.data).toEqual([{ id: '변경' }]);
  });
  expect(request).toHaveBeenCalledTimes(6);
});

const usePostResults = (viewerId: string | null) => ({
  latest: useGetPostList({ params: latest, viewerId }),
  search: useGetSearchPostList({ params: search, viewerId }),
});

it('차단과 공개 범위 변경 뒤에는 최신 글과 검색을 갱신하고 수정 후에는 돌아올 때 읽는다', async () => {
  request.mockResolvedValue(page('공개'));
  const first = renderHook(() => usePostResults('나'), { wrapper });
  await waitFor(() => expect(first.result.current.search.data).toEqual([{ id: '공개' }]));
  for (const queryKey of [getPostListQueryKey(latest), getSearchPostListQueryKey(search)]) {
    expect(client.getQueriesData({ queryKey })).toHaveLength(1);
  }
  request.mockResolvedValue(page());
  await act(() => refreshCachedBlockFilteredLists(client));
  await waitFor(() => expect(first.result.current.search.data).toEqual([]));
  expect(first.result.current.latest.data).toEqual([]);
  request.mockResolvedValue(page('재공개'));
  await act(() => refreshCachedPostLists(client));
  await waitFor(() => expect(first.result.current.search.data).toEqual([{ id: '재공개' }]));
  expect(first.result.current.latest.data).toEqual(first.result.current.search.data);
  first.unmount();

  request.mockResolvedValue(page('수정'));
  await refreshCachedPostLists(client);
  expect(request).toHaveBeenCalledTimes(6);
  const second = renderHook(() => usePostResults('나'), { wrapper });
  await waitFor(() => expect(second.result.current.search.data).toEqual([{ id: '수정' }]));
  expect(second.result.current.latest.data).toEqual(second.result.current.search.data);
});

it('글을 삭제하면 첫 조회의 늦은 응답으로도 최신 글과 검색에 되살아나지 않는다', async () => {
  const late = Promise.withResolvers<Response>();
  request.mockReturnValue(late.promise);
  const { result } = renderHook(() => usePostResults('나'), { wrapper });
  expect(request).toHaveBeenCalledTimes(2);
  request.mockResolvedValue(page('남음'));
  await act(() => removeCachedPost(client, '삭제'));
  await waitFor(() => expect(result.current.search.data).toEqual([{ id: '남음' }]));
  await act(async () => late.resolve(page('삭제')));
  expect(result.current.latest.data).toEqual([{ id: '남음' }]);
  expect(result.current.search.data).toEqual([{ id: '남음' }]);
});

it('계정 전환과 로그아웃 직후에는 앞 계정의 글을 임시 결과로도 주지 않는다', async () => {
  request.mockResolvedValue(page('앞 계정'));
  const { result, rerender } = renderHook(usePostResults, { initialProps: 'A' as string | null, wrapper });
  await waitFor(() => expect(result.current.search.data).toEqual([{ id: '앞 계정' }]));
  const late = Promise.withResolvers<Response>();
  request.mockReturnValue(late.promise);
  const pending = result.current.search.refetch();
  request.mockResolvedValue(page('새 계정'));
  rerender('B');
  expect(result.current.latest.data).toBeUndefined();
  expect(result.current.search.data).toBeUndefined();
  await waitFor(() => expect(result.current.search.data).toEqual([{ id: '새 계정' }]));
  await act(async () => {
    late.resolve(page('이전 응답'));
    await pending;
  });
  expect(result.current.latest.data).toEqual([{ id: '새 계정' }]);
  expect(result.current.search.data).toEqual([{ id: '새 계정' }]);
  rerender(null);
  expect(result.current.latest.data).toBeUndefined();
  expect(result.current.search.data).toBeUndefined();
  expect(request).toHaveBeenCalledTimes(5);
});

it.each([
  ['차단', refreshCachedBlockFilteredLists],
  ['수정·공개 범위 변경', refreshCachedPostLists],
] as const)('첫 응답 전 %s 뒤에는 최신·검색·조직 글 모두 새 요청의 결과만 남는다', async (_, refresh) => {
  const late = Promise.withResolvers<Response>();
  request.mockReturnValue(late.promise);
  const { result } = renderHook(
    () => ({
      ...usePostResults('나'),
      organization: useGetOrganizationPostsApi('org', undefined, {
        query: { queryKey: ['infinite', ...getGetOrganizationPostsApiQueryKey('org')] },
      }),
    }),
    { wrapper },
  );
  expect(request).toHaveBeenCalledTimes(3);

  request.mockResolvedValue(page('변경 후'));
  await act(async () => {
    const refreshed = refresh(client);
    late.resolve(page('변경 전'));
    await refreshed;
  });

  await waitFor(() => expect(result.current.organization.data?.data?.content).toEqual([{ id: '변경 후' }]));
  expect(result.current.latest.data).toEqual([{ id: '변경 후' }]);
  expect(result.current.search.data).toEqual([{ id: '변경 후' }]);
  expect(request).toHaveBeenCalledTimes(6);
});

it.each([
  ['차단', refreshCachedBlockFilteredLists],
  ['수정·공개 범위 변경', refreshCachedPostLists],
] as const)('첫 조회 중 %s 후 이전 응답이 마지막에 도착해도 세 글 목록에는 새 결과만 남는다', async (_, refresh) => {
  const late = Promise.withResolvers<Response>();
  request.mockReturnValue(late.promise);
  const { result, rerender } = renderHook(
    () => ({ ...usePostResults('나'), organization: useGetOrganizationPostList('org') }),
    { wrapper },
  );
  expect(request).toHaveBeenCalledTimes(3);

  request.mockImplementation(async (input) => page(new URL(String(input)).pathname));
  const expectNewResults = () => {
    expect(result.current.latest.data).toEqual([{ id: '/open-api/posts' }]);
    expect(result.current.search.data).toEqual([{ id: '/open-api/search/posts' }]);
    expect(result.current.organization.data).toEqual([{ id: '/open-api/organizations/org/posts' }]);
  };

  const refreshed = refresh(client);
  try {
    await waitFor(() => expect(request).toHaveBeenCalledTimes(6));
    await waitFor(expectNewResults);
  } finally {
    await act(async () => {
      late.resolve(page('변경 전'));
      await refreshed;
    });
  }
  rerender();
  expectNewResults();
  expect(request).toHaveBeenCalledTimes(6);
});

it.each([
  ['차단', refreshCachedBlockFilteredLists],
  ['수정·공개 범위 변경', refreshCachedPostLists],
] as const)('시리즈 첫 조회 중 %s 후 이전 응답이 늦게 와도 새 회차만 남는다', async (_, refresh) => {
  const episode = createPostListItem({ title: '새 회차' });
  const current = createSeriesDetail({ posts: [episode], postRanks: [{ postId: episode.id, rank: '0|i00000:' }] });
  const previous = createSeriesDetail({
    posts: [createPostListItem({ id: 'old' })],
    postRanks: [{ postId: 'old', rank: '0|i00000:' }],
  });
  const late = Promise.withResolvers<Response>();
  request.mockReturnValueOnce(late.promise).mockResolvedValue(response(current));
  const { result, rerender } = renderHook(() => useGetSeriesDetail(current.id), { wrapper });
  expect(request).toHaveBeenCalledTimes(1);

  const refreshed = refresh(client);
  try {
    await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(result.current.data).toEqual(current));
  } finally {
    await act(async () => {
      late.resolve(response(previous));
      await refreshed;
    });
  }

  rerender();
  expect(result.current.data).toEqual(current);
  expect(client.getQueryData(getGetSeriesDetailApiQueryKey(current.id))).toMatchObject({ data: current });
  expect(request).toHaveBeenCalledTimes(2);
});
