import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { createCategory } from '@/entities/category/testing/create-category';
import { createOrganization } from '@/entities/organization/testing/create-organization';
import { removeCachedPost } from '@/entities/post-list';
import { createPostListItem } from '@/entities/post-list/testing/create-post-list-item';
import {
  getGetOrganizationPostsApiInfiniteQueryKey,
  getSearchOrganizationCategoriesApiQueryKey,
} from '@/shared/api/generated';
import {
  organizationContentQueryFilters,
  refreshCachedBlockFilteredLists,
  refreshCachedPostLists,
} from '@/shared/api/refresh-cached-lists';
import { stubIntersectionObserver } from '@/shared/lib/stub-intersection-observer';
import { OrganizationPostList } from '@/views/organization-detail/ui/organization-post-list';

let mockSearch = '';
jest.mock('next/navigation', () => ({
  usePathname: () => '/orgs/org-1',
  useSearchParams: () => new URLSearchParams(mockSearch),
}));

// 스크롤 상자가 부르지만 jsdom에는 없는 기능이다.
Element.prototype.getAnimations ??= () => [];

const ORGANIZATION_API_PATH = '/open-api/organizations/org-1';

const originalFetch = global.fetch;
// 글 목록 주소로 온 요청만 모두 여기로 온다.
const fetchMock = jest.fn<Promise<Response>, Parameters<typeof fetch>>();
const categoryFetchMock = jest.fn<Promise<Response>, Parameters<typeof fetch>>();
const organizationFetchMock = jest.fn<Promise<Response>, Parameters<typeof fetch>>();

const FETCH_MOCKS_BY_PATH: Record<string, typeof fetchMock> = {
  [ORGANIZATION_API_PATH]: organizationFetchMock,
  [`${ORGANIZATION_API_PATH}/categories`]: categoryFetchMock,
  [`${ORGANIZATION_API_PATH}/posts`]: fetchMock,
};

const toUrl = (url: Parameters<typeof fetch>[0]) => new URL(String(url), 'https://api.example.com');

const getRequestedParams = (name: string) => fetchMock.mock.calls.map(([url]) => toUrl(url).searchParams.get(name));
const getRequestedCursors = () => getRequestedParams('cursor');

const respondWith = (data: unknown) =>
  ({
    ok: true,
    status: 200,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ data }),
  }) as unknown as Response;

const respondWithPosts = (titles: string[], nextCursor: string | null = null) => {
  const content = titles.map((title) => createPostListItem({ id: title, title }));
  return respondWith({ content, nextCursor, hasNext: nextCursor !== null, size: 20 });
};

const respondWithFailure = () =>
  ({ ok: false, status: 500, json: async () => ({ status: 998, data: null, message: '실패' }) }) as unknown as Response;

const renderPostList = (
  search = '',
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } }),
) => {
  mockSearch = search;
  const { enterViewport } = stubIntersectionObserver();
  const createPostList = () => (
    <QueryClientProvider client={queryClient}>
      <OrganizationPostList organizationId="org-1" />
    </QueryClientProvider>
  );
  const { rerender, unmount } = render(createPostList());
  // 화면이 다시 그려지기 전에 같은 신호가 또 올 수 있어 한 번에 두 번 보낸다.
  const reachListEnd = () =>
    act(async () => {
      enterViewport();
      enterViewport();
    });
  const changeSearch = (nextSearch: string) => {
    mockSearch = nextSearch;
    rerender(createPostList());
  };
  return { reachListEnd, changeSearch, unmount };
};

describe('조직 글 목록', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    categoryFetchMock.mockReset().mockResolvedValue(respondWith([]));
    organizationFetchMock.mockReset().mockResolvedValue(respondWith(createOrganization({ postCount: 3 })));
    global.fetch = (url, init) => FETCH_MOCKS_BY_PATH[toUrl(url).pathname](url, init);
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('발행한 글이 없으면 없다고 안내한다', async () => {
    fetchMock.mockResolvedValue(respondWithPosts([]));
    renderPostList();

    expect(await screen.findByText('아직 발행한 글이 없어요')).toBeInTheDocument();
  });

  it('글을 불러오지 못하면 실패했다고 알리고, 글이 없다고 안내하지 않는다', async () => {
    fetchMock.mockResolvedValue(respondWithFailure());
    renderPostList();

    expect(await screen.findByText('글을 불러오지 못했어요.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '다시 시도' })).toBeInTheDocument();
    expect(screen.queryByText('아직 발행한 글이 없어요')).not.toBeInTheDocument();
  });

  it('첫 쪽을 Enter로 다시 읽으면 한 번만 요청하고 기다리는 동안과 또 실패한 뒤에도 초점이 남는다', async () => {
    // Given
    const user = userEvent.setup();
    const retry = Promise.withResolvers<Response>();
    fetchMock.mockResolvedValueOnce(respondWithFailure()).mockReturnValueOnce(retry.promise);
    renderPostList();
    expect(screen.getByRole('status', { name: '글을 불러오는 중' })).toBeVisible();
    const button = await screen.findByRole('button', { name: '다시 시도' });
    await user.tab();
    expect(button).toHaveFocus();

    // When
    await user.keyboard('{Enter}{Enter}');
    const focused = () => button === document.activeElement;
    const during = { focused: focused(), disabled: button.getAttribute('aria-disabled') };
    expect(getRequestedCursors()).toEqual([null, null]);
    await act(async () => retry.resolve(respondWithFailure()));

    // Then
    const after = await screen.findByRole('button', { name: '다시 시도' });
    await waitFor(() => expect(after).not.toHaveAttribute('aria-disabled', 'true'));
    expect([during, focused()]).toEqual([{ focused: true, disabled: 'true' }, true]);
    expect(after).toBe(button);
    expect(button).toBeVisible();
    expect(button).toBeEnabled();
    expect(getRequestedCursors()).toEqual([null, null]);
  });

  it('목록의 끝에 닿으면 다음 쪽을 한 번만 불러 앞의 글 아래에 붙인다', async () => {
    let respondToNextPage = (_response: Response) => {};
    fetchMock.mockResolvedValueOnce(respondWithPosts(['첫 글'], 'cursor-2'));
    fetchMock.mockReturnValueOnce(new Promise((resolve) => (respondToNextPage = resolve)));
    const { reachListEnd } = renderPostList();
    expect(await screen.findByRole('link', { name: '블로그 글 첫 글' })).toBeInTheDocument();

    await reachListEnd();
    await reachListEnd();
    expect(getRequestedCursors()).toEqual([null, 'cursor-2']);

    await act(async () => respondToNextPage(respondWithPosts(['둘째 글'])));
    expect(await screen.findByRole('link', { name: '블로그 글 둘째 글' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '블로그 글 첫 글' })).toBeInTheDocument();
  });

  it('다음 쪽이 없으면 목록의 끝에 닿아도 더 부르지 않는다', async () => {
    fetchMock.mockResolvedValue(respondWithPosts(['첫 글']));
    const { reachListEnd } = renderPostList();
    expect(await screen.findByRole('link', { name: '블로그 글 첫 글' })).toBeInTheDocument();

    await reachListEnd();
    expect(getRequestedCursors()).toEqual([null]);
  });

  it('다음 쪽을 불러오지 못하면 앞의 글을 남기고, 다시 시도를 누를 때만 한 번 더 불러 이어서 보인다', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(respondWithPosts(['첫 글'], 'cursor-2'));
    fetchMock.mockResolvedValueOnce(respondWithFailure());
    fetchMock.mockResolvedValueOnce(respondWithPosts(['둘째 글']));
    const { reachListEnd } = renderPostList();
    expect(await screen.findByRole('link', { name: '블로그 글 첫 글' })).toBeInTheDocument();

    await reachListEnd();
    expect(await screen.findByText('글을 불러오지 못했어요.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '블로그 글 첫 글' })).toBeInTheDocument();

    await reachListEnd();
    expect(getRequestedCursors()).toEqual([null, 'cursor-2']);

    await user.click(screen.getByRole('button', { name: '다시 시도' }));
    expect(await screen.findByRole('link', { name: '블로그 글 둘째 글' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '블로그 글 첫 글' })).toBeInTheDocument();
    expect(screen.queryByText('글을 불러오지 못했어요.')).not.toBeInTheDocument();
    expect(getRequestedCursors()).toEqual([null, 'cursor-2', 'cursor-2']);
  });

  it('주소의 카테고리를 경로로 찾아 그 id의 글만 부른다', async () => {
    categoryFetchMock.mockResolvedValue(respondWith([createCategory({ id: 'java-id', path: 'java', postCount: 1 })]));
    fetchMock.mockResolvedValue(respondWithPosts(['자바 글']));
    renderPostList('category=java');

    expect(await screen.findByRole('link', { name: '블로그 글 자바 글' })).toBeInTheDocument();
    expect(getRequestedParams('categoryId')).toEqual(['java-id']);
  });

  it('이 조직에 없는 카테고리면 글을 부르지 않고, 맞는 글이 없다고 안내하며 다른 카테고리나 전체 글로 가는 길을 준다', async () => {
    categoryFetchMock.mockResolvedValue(respondWith([createCategory({ path: 'java', postCount: 1 })]));
    renderPostList('category=other-organization/java');

    expect(await screen.findByText('고른 카테고리에 맞는 글이 없어요')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '전체 글 보기' })).toHaveAttribute('href', '/orgs/org-1');
    expect(screen.getByRole('button', { name: '카테고리 보기' })).toHaveAccessibleDescription(
      '고른 카테고리: other-organization / java',
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('고른 카테고리에 글이 하나도 없으면 맞는 글이 없다고 안내하고, 전체로 돌아가면 글을 기다린다', async () => {
    categoryFetchMock.mockResolvedValue(respondWith([createCategory({ path: 'java', postCount: 0 })]));
    fetchMock.mockResolvedValueOnce(respondWithPosts([]));
    fetchMock.mockReturnValueOnce(new Promise(() => {}));
    const { changeSearch } = renderPostList('category=java');

    expect(await screen.findByText('고른 카테고리에 맞는 글이 없어요')).toBeInTheDocument();

    changeSearch('');
    expect(await screen.findByRole('status', { name: '글을 불러오는 중' })).toBeInTheDocument();
    expect(screen.queryByText('아직 발행한 글이 없어요')).not.toBeInTheDocument();
  });

  it('맞는 글이 없는 카테고리에서 전체로 돌아가 글을 기다리는 동안에도, 누른 옆 목록의 줄에 포커스가 남는다', async () => {
    categoryFetchMock.mockResolvedValue(respondWith([createCategory({ path: 'java', postCount: 1 })]));
    fetchMock.mockReturnValue(new Promise(() => {}));
    const { changeSearch } = renderPostList('category=other-organization/java');
    const allCategoriesLink = await screen.findByRole('link', { name: '전체, 글 3개' });
    allCategoriesLink.focus();

    changeSearch('');

    expect(await screen.findByRole('status', { name: '글을 불러오는 중' })).toBeInTheDocument();
    expect(allCategoriesLink).toHaveFocus();
    expect(screen.getAllByTestId('category-rail')).toHaveLength(1);
  });

  it('조직에 글이 하나도 없으면 카테고리 주소로 열어도 발행한 글이 없다고 안내한다', async () => {
    organizationFetchMock.mockResolvedValue(respondWith(createOrganization({ postCount: 0 })));
    renderPostList('category=java');

    expect(await screen.findByText('아직 발행한 글이 없어요')).toBeInTheDocument();
    expect(screen.queryByText('고른 카테고리에 맞는 글이 없어요')).not.toBeInTheDocument();
  });

  it('카테고리 목록을 기다리는 동안 글 뼈대만 보이고 글을 부르지 않는다', async () => {
    categoryFetchMock.mockReturnValue(new Promise(() => {}));
    fetchMock.mockResolvedValue(respondWithPosts(['다른 글']));
    renderPostList('category=java');
    await waitFor(() => expect(categoryFetchMock).toHaveBeenCalled());

    expect(screen.getByRole('status', { name: '글을 불러오는 중' })).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    { situation: '카테고리가 하나도 없으면', respondToCategories: () => respondWith([]) },
    {
      situation: '글이 있는 카테고리가 없으면',
      respondToCategories: () => respondWith([createCategory({ postCount: 0 })]),
    },
    { situation: '카테고리를 불러오지 못하면', respondToCategories: () => respondWithFailure() },
  ])('$situation 모든 글을 보이고 카테고리 버튼은 두지 않는다', async ({ respondToCategories }) => {
    categoryFetchMock.mockResolvedValue(respondToCategories());
    fetchMock.mockResolvedValue(respondWithPosts(['첫 글']));
    renderPostList();

    expect(await screen.findByRole('link', { name: '블로그 글 첫 글' })).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByText('글을 불러오지 못했어요.')).not.toBeInTheDocument();
  });

  it('카테고리를 골랐는데 목록을 불러오지 못하면 실패를 알리고, 다시 시도를 누르면 카테고리부터 읽는다', async () => {
    const user = userEvent.setup();
    categoryFetchMock.mockResolvedValueOnce(respondWithFailure());
    categoryFetchMock.mockResolvedValueOnce(respondWith([createCategory({ id: 'java-id', path: 'java' })]));
    fetchMock.mockResolvedValue(respondWithPosts(['자바 글']));
    renderPostList('category=java');

    expect(await screen.findByText('글을 불러오지 못했어요.')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: '다시 시도' }));
    expect(await screen.findByRole('link', { name: '블로그 글 자바 글' })).toBeInTheDocument();
    expect(getRequestedParams('categoryId')).toEqual(['java-id']);
  });

  it('전체에서 카테고리로 옮긴 뒤 재시도하면 오류와 초점을 유지하고 성공한 카테고리 글만 보인다', async () => {
    const user = userEvent.setup();
    const retry = Promise.withResolvers<Response>();
    categoryFetchMock.mockResolvedValue(respondWith([createCategory({ id: 'java-id', path: 'java', postCount: 1 })]));
    fetchMock
      .mockResolvedValueOnce(respondWithPosts(['다른 글']))
      .mockResolvedValueOnce(respondWithFailure())
      .mockReturnValueOnce(retry.promise)
      .mockResolvedValueOnce(respondWithPosts(['자바 글']));
    const { changeSearch } = renderPostList();
    expect(await screen.findByText('다른 글')).toBeVisible();

    changeSearch('category=java');
    const button = await screen.findByRole('button', { name: '다시 시도' });
    const expectFailure = () => {
      expect(screen.getByText('글을 불러오지 못했어요.')).toBeVisible();
      expect(screen.getByRole('button', { name: '다시 시도' })).toBe(button);
      expect(screen.queryByText('다른 글')).not.toBeInTheDocument();
    };
    expectFailure();
    button.focus();
    await user.keyboard('{Enter}{Enter}');
    await waitFor(() => expect(button).toHaveAttribute('aria-disabled', 'true'));
    expectFailure();
    expect(button).toHaveFocus();
    expect(getRequestedParams('categoryId')).toEqual([null, 'java-id', 'java-id']);

    await act(async () => retry.resolve(respondWithFailure()));
    await waitFor(() => expect(button).not.toHaveAttribute('aria-disabled', 'true'));
    expectFailure();
    expect(button).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(await screen.findByText('자바 글')).toBeVisible();
    expect(screen.queryByText('다른 글')).not.toBeInTheDocument();
    expect(screen.queryByText('글을 불러오지 못했어요.')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '다시 시도' })).not.toBeInTheDocument();
    expect(getRequestedParams('categoryId')).toEqual([null, 'java-id', 'java-id', 'java-id']);
  });

  it('카테고리를 바꾸면 새 글이 올 때까지 앞의 글을 남겨 둔다', async () => {
    let respondToCategoryPosts = (_response: Response) => {};
    categoryFetchMock.mockResolvedValue(respondWith([createCategory({ path: 'java', postCount: 1 })]));
    fetchMock.mockResolvedValueOnce(respondWithPosts(['첫 글']));
    fetchMock.mockReturnValueOnce(new Promise((resolve) => (respondToCategoryPosts = resolve)));
    const { changeSearch } = renderPostList();
    expect(await screen.findByRole('link', { name: '블로그 글 첫 글' })).toBeInTheDocument();

    changeSearch('category=java');
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(screen.getByRole('link', { name: '블로그 글 첫 글' })).toBeInTheDocument();

    await act(async () => respondToCategoryPosts(respondWithPosts(['자바 글'])));
    expect(await screen.findByRole('link', { name: '블로그 글 자바 글' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: '블로그 글 첫 글' })).not.toBeInTheDocument();
  });

  // 카테고리를 고른 주소는 서버가 글의 첫 쪽을 미리 읽지 않아, 다시 들어오면 브라우저에 남은 목록부터 쓴다.
  it('카테고리 링크로 다시 들어오면, 떠난 사이에 차단한 사람의 글이 빠진 목록을 새로 읽는다', async () => {
    categoryFetchMock.mockResolvedValue(respondWith([createCategory({ id: 'java-id', path: 'java', postCount: 2 })]));
    fetchMock.mockResolvedValueOnce(respondWithPosts(['남는 글', '차단한 사람의 글']));
    fetchMock.mockResolvedValueOnce(respondWithPosts(['남는 글']));
    // 앱처럼, 받은 지 1분이 안 된 목록은 무효화하지 않으면 다시 읽지 않는다.
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 60_000 } } });
    const { unmount } = renderPostList('category=java', queryClient);
    expect(await screen.findByRole('link', { name: '블로그 글 차단한 사람의 글' })).toBeInTheDocument();

    unmount();
    await refreshCachedBlockFilteredLists(queryClient);
    renderPostList('category=java', queryClient);

    await waitFor(() =>
      expect(screen.queryByRole('link', { name: '블로그 글 차단한 사람의 글' })).not.toBeInTheDocument(),
    );
    expect(screen.getByRole('link', { name: '블로그 글 남는 글' })).toBeInTheDocument();
    expect(getRequestedParams('categoryId')).toEqual(['java-id', 'java-id']);
  });

  it('카테고리를 Enter로 다시 읽을 때 한 번만 요청하고 실패해도 버튼에 초점을 둔다', async () => {
    const user = userEvent.setup();
    const retry = Promise.withResolvers<Response>();
    categoryFetchMock.mockResolvedValueOnce(respondWithFailure()).mockReturnValueOnce(retry.promise);
    renderPostList('category=java');
    const button = await screen.findByRole('button', { name: '다시 시도' });
    button.focus();
    await user.keyboard('{Enter}{Enter}');
    expect(button).toHaveFocus();
    expect(button).toHaveAttribute('aria-disabled', 'true');
    await act(async () => retry.resolve(respondWithFailure()));
    await waitFor(() => expect(button).not.toHaveAttribute('aria-disabled', 'true'));
    expect(button).toHaveFocus();
    expect(categoryFetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  const categoryKey = getSearchOrganizationCategoriesApiQueryKey('org-1');
  const categories = (postCount: number) => [createCategory({ id: 'java-id', path: 'java', postCount })];

  it('조회자를 바꾸면 떠난 조직의 카테고리와 고른 글도 함께 초기화한다', async () => {
    const client = new QueryClient();
    categoryFetchMock.mockResolvedValue(respondWith(categories(1)));
    fetchMock.mockResolvedValue(respondWithPosts(['자바 글']));
    const { unmount } = renderPostList('category=java', client);
    await screen.findByRole('link', { name: '블로그 글 자바 글' });
    const postsKey = getGetOrganizationPostsApiInfiniteQueryKey('org-1', { categoryId: 'java-id' });
    expect(client.getQueryData(categoryKey)).toEqual({ data: categories(1) });
    expect(client.getQueryData(postsKey)).toBeDefined();
    unmount();
    await client.resetQueries(organizationContentQueryFilters);
    expect(client.getQueryData(categoryKey)).toBeUndefined();
    expect(client.getQueryData(postsKey)).toBeUndefined();
  });

  describe.each([
    ['차단', refreshCachedBlockFilteredLists],
    ['삭제', (client: QueryClient) => removeCachedPost(client, '이전 글')],
    ['공개 범위 변경·수정', refreshCachedPostLists],
  ] as const)('%s 뒤', (_, refresh) => {
    it.each(['카테고리 대기', '글 대기', '조회 완료'])('%s 상태에서 카테고리와 글을 새로 읽는다', async (phase) => {
      const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 60_000 } } });
      const late = Promise.withResolvers<Response>();
      const waiting = phase === '카테고리 대기';
      const previous = respondWithPosts(['이전 글']);
      categoryFetchMock.mockReturnValueOnce(waiting ? late.promise : Promise.resolve(respondWith(categories(2))));
      if (!waiting) fetchMock.mockReturnValueOnce(phase === '글 대기' ? late.promise : Promise.resolve(previous));
      renderPostList('category=java', client);
      if (phase === '조회 완료') await screen.findByRole('link', { name: '블로그 글 이전 글' });
      if (!waiting) await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
      expect(categoryFetchMock).toHaveBeenCalledTimes(1);

      categoryFetchMock.mockResolvedValue(respondWith(categories(1)));
      fetchMock.mockResolvedValue(respondWithPosts(['새 글']));
      const refreshed = refresh(client);
      try {
        await screen.findByRole('link', { name: '블로그 글 새 글' });
      } finally {
        await act(async () => {
          late.resolve(waiting ? respondWith(categories(2)) : previous);
          await refreshed;
        });
      }
      expect(categoryFetchMock).toHaveBeenCalledTimes(2);
      expect(client.getQueryData(categoryKey)).toEqual({ data: categories(1) });
      expect(getRequestedParams('categoryId')).toEqual(waiting ? ['java-id'] : ['java-id', 'java-id']);
      expect(screen.getByRole('link', { name: '블로그 글 새 글' })).toBeVisible();
      expect(screen.queryByRole('link', { name: '블로그 글 이전 글' })).not.toBeInTheDocument();
    });
  });

  const parents = [
    createCategory({ id: 'plain', path: 'PostgreSQL', postCount: 1 }),
    createCategory({ id: 'space', path: 'PostgreSQL ', postCount: 2 }),
  ];
  it('주소와 정확히 일치하는 카테고리의 글만 읽고 뒤로 돌아가면 앞의 목록을 복원한다', async () => {
    categoryFetchMock.mockResolvedValue(respondWith(parents));
    fetchMock.mockImplementation(async (url) =>
      respondWithPosts(
        toUrl(url).searchParams.get('categoryId') === 'space' ? ['성능 글', '두 번째 성능 글'] : ['운영 글'],
      ),
    );
    const { changeSearch } = renderPostList(
      'category=PostgreSQL',
      new QueryClient({ defaultOptions: { queries: { staleTime: 60_000 } } }),
    );
    expect(await screen.findByText('운영 글')).toBeVisible();
    changeSearch('category=PostgreSQL%20');
    expect(await screen.findByText('성능 글')).toBeVisible();
    expect(screen.getByText('두 번째 성능 글')).toBeVisible();
    expect(screen.queryByText('운영 글')).not.toBeInTheDocument();
    changeSearch('category=PostgreSQL');
    expect(await screen.findByText('운영 글')).toBeVisible();
    expect(screen.queryByText('성능 글')).not.toBeInTheDocument();
    expect(getRequestedParams('categoryId')).toEqual(['plain', 'space']);
  });

  it('원본과 다르고 후보가 둘이면 없는 카테고리처럼 안내하고 글을 요청하지 않는다', async () => {
    categoryFetchMock.mockResolvedValue(respondWith(parents));
    fetchMock.mockResolvedValue(respondWithPosts(['다른 글']));
    renderPostList('category=%20PostgreSQL');
    expect(await screen.findByText('고른 카테고리에 맞는 글이 없어요')).toBeVisible();
    expect(screen.getByRole('link', { name: '전체 글 보기' })).toHaveAttribute('href', '/orgs/org-1');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
