import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react';

import type * as PostDetailEntity from '@/entities/post-detail';
import { useGetPostDetail } from '@/entities/post-detail';
import type { CategoryResponse, PostDetailResponse } from '@/shared/api/generated';
import { PostDetailView } from '@/views/post-detail/ui/post-detail-view';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
jest.mock('@/entities/post-detail', () => ({ useGetPostDetail: jest.fn(), useGetPostLines: () => ({}) }));
jest.mock('@/entities/user', () => ({
  startGoogleLogin: jest.fn(),
  useEnsureLoggedIn: () => () => false,
  useGetMe: () => ({}),
  UserAvatar: () => null,
}));
jest.mock('@/features/user-follow', () => ({ useUserFollow: () => ({}) }));
jest.mock('@/features/user-block', () => ({ useOpenUserBlockConfirmModal: () => jest.fn() }));
jest.mock('@/features/post-comments', () => ({ PostDetailCommentsSection: () => null }));
jest.mock('@/features/post-detail-interactions', () => ({
  PostDetailActionBar: ({ onDeleted }: { onDeleted: () => void }) => (
    <button type="button" onClick={onDeleted}>
      글 삭제
    </button>
  ),
}));
jest.mock('@/views/post-detail/model/use-record-post-view-once', () => ({ useRecordPostViewOnce: jest.fn() }));
jest.mock('@/views/post-detail/ui/post-detail-header-actions', () => ({ PostDetailHeaderActions: () => null }));
jest.mock('@/views/post-detail/ui/post-detail-toc', () => ({ PostDetailToc: () => null }));

const category: CategoryResponse = {
  id: '15c6fb01-b0b6-4b75-b303-125456789abc',
  name: 'macos',
  path: '개발 환경/운영체제/macos',
  depth: 3,
  postCount: 1,
};
const post: PostDetailResponse = {
  id: 'post-id',
  author: { id: 'author-id', name: '작성자', profileImageUrl: '', isAgent: false },
  category,
  title: 'macOS 설정',
  content: '본문',
  readingMinutes: 1,
  status: 'PUBLISHED',
  tags: [],
  viewCount: 0,
  likeCount: 0,
  commentCount: 0,
  likeStatus: 'NONE',
  isRead: false,
  coauthors: [],
  canEdit: false,
  canDelete: false,
  attachmentPresignedUrls: [],
  createdAt: '2026-11-13T00:00:00Z',
  updatedAt: '2026-11-13T00:00:00Z',
};

const renderView = (queryClient = new QueryClient()) => {
  return render(
    <QueryClientProvider client={queryClient}>
      <PostDetailView postId={post.id} />
    </QueryClientProvider>,
  );
};

const renderPost = (postCategory?: CategoryResponse, queryClient?: QueryClient) => {
  jest
    .mocked(useGetPostDetail)
    .mockReturnValue({ data: { ...post, category: postCategory } } as ReturnType<typeof useGetPostDetail>);

  return renderView(queryClient);
};

describe('글을 지운 뒤', () => {
  it('그 자리에서 삭제된 글이라고 알리고, 떠났다 돌아와도 글이 다시 보이지 않는다', async () => {
    const queryClient = new QueryClient();
    const { unmount } = renderPost(undefined, queryClient);

    fireEvent.click(screen.getByRole('button', { name: '글 삭제' }));

    expect(await screen.findByRole('heading', { name: '삭제된 글이에요' })).toBeInTheDocument();
    expect(screen.queryByText(post.title)).not.toBeInTheDocument();

    // 쓰지 않는 조회는 5분 뒤에 캐시에서 지워진다. 그보다 오래 떠나 있어도 기억해야 한다.
    jest.useFakeTimers();
    unmount();
    jest.advanceTimersByTime(10 * 60 * 1000);
    jest.useRealTimers();
    renderPost(undefined, queryClient);

    expect(screen.getByRole('heading', { name: '삭제된 글이에요' })).toBeInTheDocument();
    expect(screen.queryByText(post.title)).not.toBeInTheDocument();
  });

  it('다른 글로 옮겨 가면 그 글이 보인다', async () => {
    const queryClient = new QueryClient();
    const { rerender } = renderPost(undefined, queryClient);
    fireEvent.click(screen.getByRole('button', { name: '글 삭제' }));
    await screen.findByRole('heading', { name: '삭제된 글이에요' });

    rerender(
      <QueryClientProvider client={queryClient}>
        <PostDetailView postId="other-post-id" />
      </QueryClientProvider>,
    );

    expect(screen.getByRole('heading', { name: post.title })).toBeInTheDocument();
  });
});

describe('게시물 상세 카테고리 이동', () => {
  it('중첩 카테고리의 전체 경로를 작성자의 해당 카테고리 링크로 표시한다', () => {
    renderPost(category);

    expect(screen.getByRole('link', { name: category.path })).toHaveAttribute(
      'href',
      `/users/${post.author.id}?categoryId=${category.id}`,
    );
    expect(screen.queryByText(category.name, { exact: true })).not.toBeInTheDocument();
  });

  it('카테고리가 없는 게시물은 카테고리 배지를 표시하지 않는다', () => {
    renderPost();

    expect(screen.getByRole('heading', { name: post.title })).toBeInTheDocument();
    expect(screen.queryByText(category.path)).not.toBeInTheDocument();
    expect(screen.getAllByRole('link').every((link) => !link.getAttribute('href')?.includes('categoryId'))).toBe(true);
  });
});

describe('글을 불러오는 중인 화면', () => {
  it('조회가 끝나지 않으면 글 대신 글 모양의 뼈대를 보인다', () => {
    jest
      .mocked(useGetPostDetail)
      .mockReturnValue({ data: undefined, isPending: true, isLoading: true } as ReturnType<typeof useGetPostDetail>);

    renderView();

    expect(screen.getByRole('status', { name: '글을 불러오는 중' })).toBeInTheDocument();
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
  });

  it('조회에 실패하면 뼈대를 보이지 않는다', () => {
    jest
      .mocked(useGetPostDetail)
      .mockReturnValue({ data: undefined, isPending: false, isError: true } as ReturnType<typeof useGetPostDetail>);

    renderView();

    expect(screen.queryByRole('status', { name: '글을 불러오는 중' })).not.toBeInTheDocument();
  });
});

describe('글 조회 결과에 따른 화면', () => {
  const { getPostDetailQueryKey, useGetPostDetail: useActualGetPostDetail } =
    jest.requireActual<typeof PostDetailEntity>('@/entities/post-detail');
  const originalFetch = global.fetch;
  const fetchMock = jest.fn<Promise<Response>, Parameters<typeof fetch>>();
  const postBody = { status: 0, data: post, message: '' };

  const createResponse = (httpStatus: number, body: object = { status: 9999, data: null, message: '실패' }) => {
    const response = {
      ok: httpStatus < 400,
      status: httpStatus,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => body,
      clone: () => response,
    };

    return response as unknown as Response;
  };

  const renderFetchedPost = () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    const view = (
      <QueryClientProvider client={queryClient}>
        <PostDetailView postId={post.id} />
      </QueryClientProvider>
    );

    return { queryClient, ...render(view) };
  };

  beforeEach(() => {
    jest.mocked(useGetPostDetail).mockImplementation(useActualGetPostDetail);
    fetchMock.mockReset();
    global.fetch = fetchMock;
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it.each([
    [404, '글을 찾을 수 없어요', '주소가 잘못됐거나 볼 수 없는 글이에요.'],
    [410, '삭제된 글이에요', '작성자나 조직 관리자가 삭제해 더는 읽을 수 없어요.'],
  ])('%i 응답을 받으면 "%s"라고 알리고 홈으로 가는 링크 하나를 보인다', async (httpStatus, title, description) => {
    fetchMock.mockResolvedValue(createResponse(httpStatus));

    renderFetchedPost();

    expect(await screen.findByRole('heading', { level: 1, name: title })).toBeVisible();
    expect(screen.getByText(description)).toBeVisible();
    expect(screen.getAllByRole('link')).toHaveLength(1);
    expect(screen.getByRole('link', { name: '홈으로 가기' })).toHaveAttribute('href', '/');
    expect(screen.queryByRole('button', { name: '다시 시도' })).not.toBeInTheDocument();
  });

  it.each([
    ['500 응답', () => Promise.resolve(createResponse(500))],
    ['네트워크 끊김', () => Promise.reject(new TypeError('Failed to fetch'))],
    // 토큰을 새로 받는 요청도 401이라 로그인을 되살리지 못한 경우다.
    ['끝내 풀리지 않은 401', () => Promise.resolve(createResponse(401, { status: 3003 }))],
  ])('%s이면 불러오지 못했다고 알리고, "다시 시도"가 성공하면 글을 보인다', async (_, fail) => {
    fetchMock.mockImplementation(fail);
    renderFetchedPost();
    expect(await screen.findByText('글을 불러오지 못했어요')).toBeVisible();
    expect(screen.queryByRole('link', { name: '홈으로 가기' })).not.toBeInTheDocument();

    fetchMock.mockImplementation(async () => createResponse(200, postBody));
    fireEvent.click(screen.getByRole('button', { name: '다시 시도' }));

    expect(await screen.findByRole('heading', { level: 1, name: post.title })).toBeVisible();
    expect(screen.queryByText('글을 불러오지 못했어요')).not.toBeInTheDocument();
  });

  it('"다시 시도"를 누르면 다시 읽는 동안에도, 또 실패한 뒤에도 그 버튼에 포커스가 남는다', async () => {
    let finishRetry = (_: Response) => {};
    fetchMock
      .mockResolvedValueOnce(createResponse(500))
      .mockReturnValueOnce(new Promise((resolve) => (finishRetry = resolve)));
    const waitForScreenUpdate = () => act(async () => new Promise<void>((resolve) => setTimeout(resolve)));
    renderFetchedPost();
    const retryButton = await screen.findByRole('button', { name: '다시 시도' });

    retryButton.focus();
    fireEvent.click(retryButton);
    await waitForScreenUpdate();

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('button', { name: '다시 시도' })).toHaveFocus();

    finishRetry(createResponse(500));
    await waitForScreenUpdate();

    expect(screen.getByRole('button', { name: '다시 시도' })).toHaveFocus();
  });

  it('로그인이 만료됐으면 토큰을 새로 받는 동안 뼈대를 보이고, 다시 부른 결과를 보인다', async () => {
    let finishRefresh = (_: Response) => {};
    fetchMock
      .mockResolvedValueOnce(createResponse(401, { status: 3003 }))
      .mockReturnValueOnce(new Promise((resolve) => (finishRefresh = resolve)))
      .mockResolvedValueOnce(createResponse(200, postBody));

    renderFetchedPost();
    await act(async () => {});

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('status', { name: '글을 불러오는 중' })).toBeInTheDocument();

    await act(async () => finishRefresh(createResponse(200)));

    expect(await screen.findByRole('heading', { level: 1, name: post.title })).toBeVisible();
  });

  it.each([404, 410, 500])(
    '글을 읽는 동안 다시 부른 조회가 %i 응답으로 실패해도 읽던 글을 남긴다',
    async (httpStatus) => {
      fetchMock.mockResolvedValueOnce(createResponse(200, postBody)).mockResolvedValue(createResponse(httpStatus));
      const { queryClient } = renderFetchedPost();
      await screen.findByRole('heading', { level: 1, name: post.title });
      const queryKey = getPostDetailQueryKey(post.id);

      await act(async () => {
        await queryClient.invalidateQueries({ queryKey });
        // 실패가 화면에 전해질 때까지 한 박자 기다린다.
        await new Promise((resolve) => setTimeout(resolve));
      });

      expect(queryClient.getQueryState(queryKey)?.status).toBe('error');
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(post.title);
      expect(screen.getByText(post.content)).toBeVisible();
      expect(screen.queryByRole('button', { name: '다시 시도' })).not.toBeInTheDocument();
    },
  );
});
