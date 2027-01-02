import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';

import { createCategory } from '@/entities/category/testing/create-category';
import { createPostListItem } from '@/entities/post-list/testing/create-post-list-item';
import { createRoom } from '@/entities/room/testing/create-room';
import { createSearchPost } from '@/entities/search/testing/create-search-post';
import { createUserProfile } from '@/entities/user/testing/create-user-profile';
import { getSearchCategoriesApiQueryKey } from '@/shared/api/generated';
import { PostListView } from '@/views/post-list/ui/post-list-view';
import { PostWriteDraftListView } from '@/views/post-write/ui/post-write-draft-list-view';
import { RoomListResults } from '@/views/room-list/ui/room-list-results';
import { SearchPostResults } from '@/views/search/ui/search-post-results';
import { UserPostTab } from '@/views/user-detail/ui/user-post-tab';

let mockSearch = '';
// 스크롤 상자가 쓰는 애니메이션 조회는 jsdom에 없다.
Element.prototype.getAnimations ??= () => [];

jest.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(mockSearch),
  useRouter: () => ({ back: jest.fn(), push: jest.fn() }),
  usePathname: () => '/',
}));

type List = {
  name: string;
  category?: string;
  path: string;
  screen: ReactNode;
  createRow: (id: string) => unknown;
};

const DRAFT_LIST: List = {
  name: '임시저장 목록',
  path: '/api/posts/drafts',
  screen: <PostWriteDraftListView />,
  createRow: (id) => createPostListItem({ id }),
};

const LISTS: List[] = [
  {
    name: '글 목록',
    path: '/open-api/posts',
    screen: <PostListView />,
    createRow: (id) => createPostListItem({ id }),
  },
  {
    name: '프로필의 카테고리 글 목록',
    category: 'java',
    path: '/open-api/users/user-id/posts',
    screen: <UserPostTab profile={createUserProfile({ id: 'user-id', personalPostCount: 3 })} />,
    createRow: (id) => createPostListItem({ id }),
  },
  {
    name: '블로그 탭 개인 글 목록',
    path: '/open-api/users/user-id/posts',
    screen: <UserPostTab profile={createUserProfile({ id: 'user-id', personalPostCount: 3 })} />,
    createRow: (id) => createPostListItem({ id }),
  },
  {
    name: '블로그 탭 조직 글 목록',
    path: '/open-api/users/user-id/posts',
    screen: <UserPostTab profile={createUserProfile({ id: 'user-id', organizationPostCount: 3 })} />,
    createRow: (id) => createPostListItem({ id }),
  },
  {
    name: '방 목록',
    path: '/open-api/rooms',
    screen: <RoomListResults keyword="" onClearSearch={() => {}} />,
    createRow: (id) => createRoom({ id }),
  },
  {
    name: '검색한 글 목록',
    path: '/open-api/search/posts',
    screen: <SearchPostResults keyword="인덱스" onOpenTab={() => {}} />,
    createRow: (id) => createSearchPost({ id }),
  },
  DRAFT_LIST,
];

const originalFetch = global.fetch;
const fetchMock = jest.fn<Promise<Response>, Parameters<typeof fetch>>();

const createResponse = (data: unknown, status = 200) =>
  ({
    ok: status === 200,
    status,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ data }),
  }) as unknown as Response;

const createFailure = () => createResponse(null, 500);

const createPage = (list: List, cursor: string | null, pageCount: number) => {
  const pageNumber = Number(cursor ?? 0);
  const nextCursor = pageNumber + 1 < pageCount ? String(pageNumber + 1) : null;

  return createResponse({ content: [list.createRow(`row-${pageNumber}`)], nextCursor, hasNext: nextCursor !== null });
};

const getPath = (url: RequestInfo | URL) => new URL(String(url), 'https://api.example.com').pathname;
const getCursor = (url: RequestInfo | URL) =>
  new URL(String(url), 'https://api.example.com').searchParams.get('cursor');

const respondWithPages = (
  list: List,
  pageCount: number,
  respondToPage?: (cursor: string | null) => Promise<Response>,
) =>
  fetchMock.mockImplementation(async (url) => {
    if (list.category && getPath(url).endsWith('/categories'))
      return createResponse([createCategory({ id: list.category, postCount: 3 })]);
    if (getPath(url) !== list.path) return createResponse([]);

    return respondToPage?.(getCursor(url)) ?? createPage(list, getCursor(url), pageCount);
  });

const getRequestedCursors = (list: List) =>
  fetchMock.mock.calls.filter(([url]) => getPath(url) === list.path).map(([url]) => getCursor(url));

// jsdom에는 IntersectionObserver가 없다. 브라우저처럼 지켜보기를 시작할 때와 보임이 바뀔 때만 알린다.
const watchListEnd = () => {
  const watchers = new Set<() => void>();
  let isIntersecting = false;

  class FakeIntersectionObserver {
    private readonly notify = () => this.callback([{ isIntersecting } as IntersectionObserverEntry], this as never);

    constructor(private readonly callback: IntersectionObserverCallback) {}

    observe() {
      watchers.add(this.notify);
      queueMicrotask(() => watchers.has(this.notify) && this.notify());
    }

    unobserve() {
      watchers.delete(this.notify);
    }

    disconnect() {
      watchers.delete(this.notify);
    }
  }

  Object.defineProperty(window, 'IntersectionObserver', { configurable: true, value: FakeIntersectionObserver });

  return {
    reachListEnd: () =>
      act(async () => {
        isIntersecting = true;
        watchers.forEach((notify) => notify());
      }),
  };
};

const passTime = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));

const openList = async (list: List) => {
  mockSearch = list.category ? `category=${list.category}` : '';
  const listEnd = watchListEnd();
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 0, staleTime: 60_000 } } });
  if (list.category) {
    queryClient.setQueryData(getSearchCategoriesApiQueryKey('user-id', { path: '' }), {
      data: [createCategory({ id: list.category, postCount: 3 })],
    });
  }
  render(<QueryClientProvider client={queryClient}>{list.screen}</QueryClientProvider>);
  await passTime(0);
  if (list.category) {
    expect(
      fetchMock.mock.calls.some(([url]) => new URL(String(url)).searchParams.get('categoryId') === list.category),
    ).toBe(true);
  }

  return { queryClient, ...listEnd };
};

// 첫 쪽의 답을 붙잡아 두어 목록을 다시 읽는 중인 화면을 만든다.
const startHeldRefetch = async (
  list: List,
  queryClient: QueryClient,
  respondToNextPage = (cursor: string) => createPage(list, cursor, 2),
) => {
  let answer: (response: Response) => void = () => {};
  const heldResponse = new Promise<Response>((resolve) => {
    answer = resolve;
  });
  respondWithPages(list, 2, async (cursor) => (cursor ? respondToNextPage(cursor) : heldResponse));
  await act(async () => {
    void queryClient.invalidateQueries();
  });
  // TanStack Query는 다시 읽기 시작한 것을 타이머로 화면에 알린다.
  await passTime(0);

  return { finishRefetch: (response: Response) => act(async () => answer(response)) };
};

beforeEach(() => {
  jest.useFakeTimers();
  fetchMock.mockReset();
  global.fetch = fetchMock;
});

afterEach(() => {
  jest.useRealTimers();
  global.fetch = originalFetch;
});

describe.each(LISTS)('$name의 이어 보기', (list) => {
  it.each([
    { ending: '끝나면', respondToRefetch: () => createPage(list, null, 2) },
    { ending: '실패해도', respondToRefetch: createFailure },
  ])('다시 읽는 중에 끝에 닿아도, 다시 읽기가 $ending 다음 쪽을 읽는다', async ({ respondToRefetch }) => {
    respondWithPages(list, 2);
    const { queryClient, reachListEnd } = await openList(list);
    const { finishRefetch } = await startHeldRefetch(list, queryClient);

    await reachListEnd();
    await finishRefetch(respondToRefetch());
    await passTime(0);

    expect(getRequestedCursors(list)).toEqual([null, null, '1']);
  });

  it('다음 쪽을 받은 뒤에도 끝이 계속 보이면 그다음 쪽을 읽는다', async () => {
    respondWithPages(list, 3);
    const { reachListEnd } = await openList(list);

    await reachListEnd();
    await passTime(0);

    expect(getRequestedCursors(list)).toEqual([null, '1', '2']);
  });

  it('다음 쪽 읽기가 실패한 채 끝에 있으면 되풀이해 읽지 않는다', async () => {
    respondWithPages(list, 3, async (cursor) => (cursor ? createFailure() : createPage(list, cursor, 3)));
    const { reachListEnd } = await openList(list);

    await reachListEnd();
    await passTime(1000);

    expect(getRequestedCursors(list)).toEqual([null, '1']);
  });
});

describe('임시저장 목록 다시 읽기', () => {
  it('다음 쪽 읽기가 실패한 뒤 끝에 있는 채로 다시 읽으면, 다시 읽기를 취소하지 않고 목록에 반영한다', async () => {
    respondWithPages(DRAFT_LIST, 2, async (cursor) => (cursor ? createFailure() : createPage(DRAFT_LIST, cursor, 2)));
    const { queryClient, reachListEnd } = await openList(DRAFT_LIST);
    await reachListEnd();
    await passTime(0);
    const { finishRefetch } = await startHeldRefetch(DRAFT_LIST, queryClient, createFailure);

    const renamedDraft = createPostListItem({ id: 'row-0', title: '고친 제목' });
    await finishRefetch(createResponse({ content: [renamedDraft], nextCursor: '1', hasNext: true }));
    await passTime(0);

    expect(screen.getByText('고친 제목')).toBeInTheDocument();
  });
});
