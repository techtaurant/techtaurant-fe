import { type InfiniteData, QueryClient, QueryObserver } from '@tanstack/react-query';

import { getPostListQueryKey } from '@/entities/post-list/api/use-get-post-list';
import { removeCachedPost } from '@/entities/post-list/lib/remove-cached-post';
import {
  getGetPostsApiQueryKey,
  getGetSearchPostsApiInfiniteQueryKey,
  getGetSearchSummaryApiQueryKey,
} from '@/shared/api/generated';

const createPages = (...postIds: string[]) => ({
  pageParams: [undefined],
  pages: [{ data: { content: postIds.map((id) => ({ id })) } }],
});

// 전체 탭의 묶음은 메시지 조회의 앞부분 뒤에 묶음 API의 키를 잇는다.
const SUMMARY_QUERY_KEY = ['messages', ...getGetSearchSummaryApiQueryKey({ keyword: '인덱스' })];

const createSummary = (totalCount: number, ...postIds: string[]) => ({
  data: {
    posts: { totalCount, content: postIds.map((id) => ({ id })) },
    messages: { totalCount: 0, content: [] },
    organizations: { totalCount: 1, content: [{ id: 'organization-id' }] },
    users: { totalCount: 0, content: [] },
  },
});

describe('목록 캐시에서 지운 글 빼기', () => {
  it('이어 보는 목록과 카테고리 목록에서 그 글만 빼고 다시 읽게 한다', async () => {
    const queryClient = new QueryClient();
    const categoryListQueryKey = [...getPostListQueryKey({ sort: 'LATEST' }), 'categories', ['category-id']];
    queryClient.setQueryData(getPostListQueryKey(), createPages('post-id', 'other-id'));
    queryClient.setQueryData(categoryListQueryKey, [{ id: 'other-id' }, { id: 'post-id' }]);

    await removeCachedPost(queryClient, 'post-id');

    expect(queryClient.getQueryData(getPostListQueryKey())).toEqual(createPages('other-id'));
    expect(queryClient.getQueryData(categoryListQueryKey)).toEqual([{ id: 'other-id' }]);
    expect(queryClient.getQueryState(getPostListQueryKey())?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(categoryListQueryKey)?.isInvalidated).toBe(true);
  });

  it('검색 결과에서도 그 글만 빼고 다시 읽게 한다', async () => {
    const queryClient = new QueryClient();
    const searchQueryKey = getGetSearchPostsApiInfiniteQueryKey({ keyword: '인덱스' });
    queryClient.setQueryData(searchQueryKey, createPages('post-id', 'other-id'));

    await removeCachedPost(queryClient, 'post-id');

    expect(queryClient.getQueryData(searchQueryKey)).toEqual(createPages('other-id'));
    expect(queryClient.getQueryState(searchQueryKey)?.isInvalidated).toBe(true);
  });

  it('전체 탭의 묶음에서도 그 글만 빼고 글의 수를 줄인 뒤 다시 읽게 한다', async () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(SUMMARY_QUERY_KEY, createSummary(5, 'other-id', 'post-id', 'next-id'));

    await removeCachedPost(queryClient, 'post-id');

    expect(queryClient.getQueryData(SUMMARY_QUERY_KEY)).toEqual(createSummary(4, 'other-id', 'next-id'));
    expect(queryClient.getQueryState(SUMMARY_QUERY_KEY)?.isInvalidated).toBe(true);
  });

  it('묶음에 담기지 않은 글을 지우면 수를 짐작해 줄이지 않고 다시 읽게만 한다', async () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(SUMMARY_QUERY_KEY, createSummary(5, 'other-id'));

    await removeCachedPost(queryClient, 'post-id');

    expect(queryClient.getQueryData(SUMMARY_QUERY_KEY)).toEqual(createSummary(5, 'other-id'));
    expect(queryClient.getQueryState(SUMMARY_QUERY_KEY)?.isInvalidated).toBe(true);
  });

  it('쪽으로 나뉘지 않은 응답은 고치지 않고 다시 읽게만 한다', async () => {
    const queryClient = new QueryClient();
    const [response] = createPages('post-id').pages;
    queryClient.setQueryData(getGetPostsApiQueryKey(), response);

    await removeCachedPost(queryClient, 'post-id');

    expect(queryClient.getQueryData(getGetPostsApiQueryKey())).toEqual(response);
    expect(queryClient.getQueryState(getGetPostsApiQueryKey())?.isInvalidated).toBe(true);
  });

  it('서버의 시계가 빨라도 목록을 받은 때를 앞당기지 않는다', async () => {
    const queryClient = new QueryClient();
    const receivedAt = Date.now() + 60_000;
    queryClient.setQueryData(getPostListQueryKey(), createPages('post-id'), { updatedAt: receivedAt });

    await removeCachedPost(queryClient, 'post-id');

    expect(queryClient.getQueryState(getPostListQueryKey())?.dataUpdatedAt).toBe(receivedAt);
  });

  it('처음 읽던 목록은 지우기 전의 응답을 버리고 새로 읽는다', async () => {
    const queryClient = new QueryClient();
    const queryFn = jest
      .fn<Promise<InfiniteData<unknown>>, []>()
      .mockReturnValueOnce(new Promise(() => {}))
      .mockResolvedValue(createPages('other-id'));
    const stopReading = new QueryObserver(queryClient, { queryKey: getPostListQueryKey(), queryFn }).subscribe(
      () => {},
    );

    await removeCachedPost(queryClient, 'post-id');

    expect(queryClient.getQueryData(getPostListQueryKey())).toEqual(createPages('other-id'));
    stopReading();
  });
});
