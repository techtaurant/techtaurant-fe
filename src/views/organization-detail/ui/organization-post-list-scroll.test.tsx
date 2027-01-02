import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';

import { createPostListItem } from '@/entities/post-list/testing/create-post-list-item';
import { OrganizationPostList } from '@/views/organization-detail/ui/organization-post-list';

// 화면이 주소의 검색어를 읽어도 카테고리를 고르지 않은 상태로 본다.
jest.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams() }));

const POSTS_PATH = '/open-api/organizations/org-1/posts';

const originalFetch = global.fetch;
const fetchMock = jest.fn<Promise<Response>, Parameters<typeof fetch>>();

const toUrl = (url: Parameters<typeof fetch>[0]) => new URL(String(url), 'https://api.example.com');
const getRequestedCursors = () => fetchMock.mock.calls.map(([url]) => toUrl(url).searchParams.get('cursor'));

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

// 브라우저의 IntersectionObserver처럼 지켜보기 시작할 때와 보임이 바뀔 때만 알린다. 계속 보이는 끝은 다시 알리지 않는다.
let isListEndVisible = false;
const watchedElements = new Map<Element, () => void>();

class BrowserLikeIntersectionObserver {
  constructor(private readonly callback: IntersectionObserverCallback) {}

  observe(element: Element) {
    const notify = () => {
      const entry = { isIntersecting: isListEndVisible, target: element } as IntersectionObserverEntry;
      this.callback([entry], this as unknown as IntersectionObserver);
    };
    watchedElements.set(element, notify);
    queueMicrotask(() => watchedElements.get(element) === notify && notify());
  }

  unobserve(element: Element) {
    watchedElements.delete(element);
  }

  disconnect() {
    watchedElements.clear();
  }
}

const scrollToListEnd = () =>
  act(async () => {
    isListEndVisible = true;
    watchedElements.forEach((notify) => notify());
  });

const renderPostList = () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <OrganizationPostList organizationId="org-1" />
    </QueryClientProvider>,
  );
  return { queryClient };
};

const findPost = (title: string) => screen.findByRole('link', { name: `블로그 글 ${title}` });

describe('조직 글 목록 이어 보기', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    watchedElements.clear();
    isListEndVisible = false;
    window.IntersectionObserver = BrowserLikeIntersectionObserver as unknown as typeof IntersectionObserver;
    // 글 목록이 아닌 조회에는 빈 답을 준다.
    global.fetch = async (url, init) => (toUrl(url).pathname === POSTS_PATH ? fetchMock(url, init) : respondWith(null));
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it.each([
    { outcome: '끝나면', respondToRefetch: () => respondWithPosts(['첫 글'], 'cursor-2') },
    { outcome: '실패해도', respondToRefetch: () => respondWithFailure() },
  ])('목록을 다시 읽는 중에 끝에 닿으면, 다시 읽기가 $outcome 다음 쪽을 이어 붙인다', async ({ respondToRefetch }) => {
    let finishRefetch = () => {};
    fetchMock.mockResolvedValueOnce(respondWithPosts(['첫 글'], 'cursor-2'));
    fetchMock.mockReturnValueOnce(new Promise((resolve) => (finishRefetch = () => resolve(respondToRefetch()))));
    fetchMock.mockResolvedValueOnce(respondWithPosts(['둘째 글']));
    const { queryClient } = renderPostList();
    expect(await findPost('첫 글')).toBeInTheDocument();

    act(() => void queryClient.invalidateQueries());
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    await scrollToListEnd();
    expect(getRequestedCursors()).toEqual([null, null]);
    await act(async () => finishRefetch());

    expect(await findPost('둘째 글')).toBeInTheDocument();
    expect(getRequestedCursors()).toEqual([null, null, 'cursor-2']);
  });

  it('다음 쪽을 붙인 뒤에도 목록의 끝이 보이면 그다음 쪽을 이어 붙인다', async () => {
    fetchMock.mockResolvedValueOnce(respondWithPosts(['첫 글'], 'cursor-2'));
    fetchMock.mockResolvedValueOnce(respondWithPosts(['둘째 글'], 'cursor-3'));
    fetchMock.mockResolvedValueOnce(respondWithPosts(['셋째 글']));
    renderPostList();
    expect(await findPost('첫 글')).toBeInTheDocument();

    await scrollToListEnd();

    expect(await findPost('셋째 글')).toBeInTheDocument();
    expect(getRequestedCursors()).toEqual([null, 'cursor-2', 'cursor-3']);
  });

  it('다음 쪽을 불러오지 못하면 끝이 계속 보여도 스스로 다시 부르지 않는다', async () => {
    fetchMock.mockResolvedValueOnce(respondWithPosts(['첫 글'], 'cursor-2'));
    fetchMock.mockResolvedValue(respondWithFailure());
    renderPostList();
    expect(await findPost('첫 글')).toBeInTheDocument();

    await scrollToListEnd();
    expect(await screen.findByText('글을 불러오지 못했어요.')).toBeInTheDocument();
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));

    expect(getRequestedCursors()).toEqual([null, 'cursor-2']);
  });
});
