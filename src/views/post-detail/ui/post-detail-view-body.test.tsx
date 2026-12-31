import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import type { PropsWithChildren } from 'react';

import { getPostDetailQueryKey } from '@/entities/post-detail';
import type { PostDetailResponse, PostLinesResponse } from '@/shared/api/generated';
import { stubViewportWidth } from '@/shared/lib/stub-viewport-width';
import { Toaster } from '@/shared/ui/toast';
import { PostDetailView } from '@/views/post-detail/ui/post-detail-view';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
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
  PostDetailActionBar: ({ children }: PropsWithChildren) => children,
  PostVoteControl: ({ likeCount }: { likeCount: number }) => <p>추천 {likeCount}</p>,
}));
jest.mock('@/views/post-detail/ui/post-detail-header-actions', () => ({ PostDetailHeaderActions: () => null }));
jest.mock('@/views/post-detail/ui/post-detail-toc', () => ({ PostDetailToc: () => null }));

// BE는 값이 없는 칸을 빼지 않고 null로 보낸다. 만들어진 타입에는 null이 없다.
type EmptyField = 'subtitle' | 'organization' | 'category' | 'thumbnailAttachmentId';
type PostDetailBody = Omit<PostDetailResponse, EmptyField> & Record<EmptyField, null>;

const POST_ID = '01a2bdfe-702f-7635-b61e-303a708fcfbc';
const ATTACHMENT_ID = '550e8400-e29b-41d4-a716-446655440000';
const UPDATED_AT = '2026-12-13T00:02:00.419502Z';
const POST_LINES: PostLinesResponse = {
  postUpdatedAt: UPDATED_AT,
  lines: [{ id: 'a8ea50b2-1', lineNumber: 1, isCode: false }],
};

// 글을 읽을 때마다 추천 점수가 늘고 이미지의 임시 주소가 새로 온다.
const createPostDetail = (likeCount: number): PostDetailBody => ({
  id: POST_ID,
  title: '비동기 I/O 켜기',
  subtitle: null,
  content: `읽기가 빨라졌어요.\n\n![측정 결과](${ATTACHMENT_ID})`,
  readingMinutes: 1,
  author: { id: '01a2bdfe-700e-7bc1-a39f-426dc6f01415', name: '김디비', profileImageUrl: '', isAgent: false },
  organization: null,
  coauthors: [],
  category: null,
  tags: [],
  viewCount: 1,
  likeCount,
  commentCount: 0,
  likeStatus: 'NONE',
  status: 'PUBLISHED',
  isRead: false,
  canEdit: false,
  canDelete: false,
  thumbnailAttachmentId: null,
  attachmentPresignedUrls: [
    { attachmentId: ATTACHMENT_ID, presignedUrl: `https://media.example.com/result.png?signature=${likeCount}` },
  ],
  createdAt: '2026-12-13T00:00:00.415785Z',
  updatedAt: UPDATED_AT,
});

const createJsonResponse = (status: number, data: object | null) =>
  ({
    ok: status === 200,
    status,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ status, message: '', data }),
  }) as unknown as Response;

const originalFetch = global.fetch;

const stubApi = (postLinesResponse: Response, postDetail = createPostDetail(2)) => {
  global.fetch = jest.fn(async (url, init) => {
    if (String(url).endsWith('/lines')) return postLinesResponse;
    if (init?.method === 'POST') return createJsonResponse(200, null);

    return createJsonResponse(200, postDetail);
  });
};

// 서버가 읽어 둔 글로 화면을 연다. 화면은 조회를 기록한 뒤 글을 다시 읽는다.
const openPost = () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 60_000 } } });
  queryClient.setQueryData(getPostDetailQueryKey(POST_ID), { status: 200, message: 'OK', data: createPostDetail(1) });

  render(
    <QueryClientProvider client={queryClient}>
      <PostDetailView postId={POST_ID} />
      <Toaster />
    </QueryClientProvider>,
  );
};

const passMoment = () => act(() => new Promise((resolve) => setTimeout(resolve, 100)));

describe('글을 연 뒤의 본문', () => {
  beforeAll(() => {
    stubViewportWidth(1440);
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('본문의 줄에 서버가 준 같은 번호의 줄 id를 붙인다', async () => {
    stubApi(createJsonResponse(200, POST_LINES));
    openPost();

    const paragraph = screen.getByText('읽기가 빨라졌어요.');
    await waitFor(() => expect(paragraph).toHaveAttribute('data-line', POST_LINES.lines[0].id));
  });

  it('글을 다시 읽어 이미지의 임시 주소만 바뀌면 본문을 새로 그리지 않는다', async () => {
    stubApi(createJsonResponse(200, POST_LINES));
    openPost();
    const image = screen.getByRole('img', { name: '측정 결과' });
    const paragraph = screen.getByText('읽기가 빨라졌어요.');

    expect(await screen.findByText('추천 2')).toBeInTheDocument();
    await passMoment();

    expect(image).toBeInTheDocument();
    expect(paragraph).toBeInTheDocument();
    expect(image).toHaveAttribute('src', 'https://media.example.com/result.png?signature=1');
  });

  it('글을 다시 읽어도 조회는 한 번만 기록한다', async () => {
    stubApi(createJsonResponse(200, POST_LINES));
    openPost();

    expect(await screen.findByText('추천 2')).toBeInTheDocument();
    await passMoment();

    const postRequests = jest.mocked(global.fetch).mock.calls.filter(([, init]) => init?.method === 'POST');
    expect(postRequests.map(([url]) => String(url))).toEqual([
      expect.stringMatching(new RegExp(`/posts/${POST_ID}/view-logs$`)),
    ]);
  });

  it('글이 고쳐지면 새 본문을 그때 받은 이미지 주소로 그린다', async () => {
    const editedAt = '2026-12-13T00:03:00.215785Z';
    const editedContent = `고친 글이에요.\n\n![측정 결과](${ATTACHMENT_ID})`;
    stubApi(createJsonResponse(200, { ...POST_LINES, postUpdatedAt: editedAt }), {
      ...createPostDetail(2),
      content: editedContent,
      updatedAt: editedAt,
    });
    openPost();

    expect(await screen.findByText('고친 글이에요.')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: '측정 결과' })).toHaveAttribute(
      'src',
      'https://media.example.com/result.png?signature=2',
    );
  });

  it('줄 목록을 읽지 못해도 글을 그대로 보이고 오류를 알리지 않는다', async () => {
    stubApi(createJsonResponse(500, null));
    openPost();

    expect(await screen.findByText('추천 2')).toBeInTheDocument();
    await passMoment();

    expect(screen.getByRole('heading', { name: '비동기 I/O 켜기' })).toBeVisible();
    expect(screen.getByText('읽기가 빨라졌어요.')).toBeVisible();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByText(/못했|실패|오류/)).not.toBeInTheDocument();
  });
});
