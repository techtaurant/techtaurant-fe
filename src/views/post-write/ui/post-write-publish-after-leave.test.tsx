import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type * as React from 'react';

import { getPostListQueryKey } from '@/entities/post-list';
import type { CreatePostRequest, PostDetailResponse } from '@/shared/api/generated';
import { ModalProvider } from '@/shared/ui/modal';
import { toast, Toaster } from '@/shared/ui/toast';
import { PostWriteView } from '@/views/post-write/ui/post-write-view';

type User = ReturnType<typeof userEvent.setup>;
type ServerPost = Pick<PostDetailResponse, 'content' | 'id' | 'status' | 'title'> &
  Required<Pick<CreatePostRequest, 'categoryPath' | 'tags'>> &
  Pick<CreatePostRequest, 'thumbnailAttachmentId'>;

const ME = { id: 'my-id', name: '김디비', email: 'me@example.com', profileImageUrl: '' };
const AUTO_SAVE_DELAY_MS = 30_000;
const PUBLISH_WAIT_LIMIT_MS = 15_000;
const PUBLISH_FAILED_MESSAGE = '발행하지 못했어요. 잠시 후 다시 시도해주세요.';
const PUBLISH_RESULT_UNKNOWN_MESSAGE = '발행됐는지 확인하지 못했어요. 새 탭에서 내 글을 확인한 뒤 다시 시도해주세요.';
const PUBLISH_RESULT_UNKNOWN_UNSAVED_MESSAGE = `${PUBLISH_RESULT_UNKNOWN_MESSAGE} 고친 내용은 아직 저장되지 않았어요.`;
const SAVE_PENDING_MESSAGE = '앞선 저장이 끝나지 않아 발행하지 못했어요. 잠시 후 다시 시도해주세요.';
const SAVE_RESULT_UNKNOWN_MESSAGE =
  '앞서 저장됐는지 확인하지 못해 발행하지 않았어요. 임시저장 목록을 확인한 뒤 다시 시도해주세요.';
const ALREADY_PUBLISHED_MESSAGE = '이미 발행한 글이라 임시저장할 수 없어요. 고친 내용을 반영하려면 다시 발행해주세요.';
const UNSAVED_LABEL = '저장 안 됨';
const IMAGE_UPLOADING_MESSAGE = '이미지를 올리는 중이에요. 다 올린 뒤에 발행해주세요.';
const UPLOAD_FAILED_MESSAGE = '이미지를 업로드하지 못했어요. 잠시 후 다시 시도해주세요.';
const DRAFT_SETTINGS = { categoryPath: 'database', status: 'DRAFT', tags: [] } satisfies Partial<ServerPost>;
const DRAFT_A: ServerPost = { ...DRAFT_SETTINGS, id: 'draft-a', title: '글A', content: '글A의 본문' };
const DRAFT_B: ServerPost = { ...DRAFT_SETTINGS, id: 'draft-b', title: '글B', content: '글B의 본문' };
const PUBLISHED_B: ServerPost = { ...DRAFT_B, status: 'PUBLISHED' };
const NEW_POST = { title: '새 글', content: '새 글의 본문', status: 'PUBLISHED' };
const IMAGE_ID = '0f9d1c7e-3b52-4c1a-9a55-7f2f6f1f0a11';
const IMAGE_MARKDOWN = `![사진.png](${IMAGE_ID})`;
const UPLOAD_URL = 'https://upload.example.com/image';

const mockAddress = {
  listeners: new Set<() => void>(),
  searchParams: new URLSearchParams(),
};
const mockMoveTo = (address: string) => window.history.pushState(null, '', address);
const mockRouter = { back: jest.fn(), push: mockMoveTo, replace: mockMoveTo };

jest.mock('next/navigation', () => {
  const { useSyncExternalStore } = jest.requireActual<typeof React>('react');
  const subscribe = (listener: () => void) => {
    mockAddress.listeners.add(listener);
    return () => mockAddress.listeners.delete(listener);
  };

  return {
    useRouter: () => mockRouter,
    usePathname: () => window.location.pathname,
    useSearchParams: () => useSyncExternalStore(subscribe, () => mockAddress.searchParams),
  };
});

const originalFetch = global.fetch;
let serverPosts: ServerPost[] = [];
// 서버가 처리한 뒤 응답이 오다 끊기면 'disconnected', 중간 서버가 대신 답하면 그 HTTP 상태다.
type LostResponse = 'disconnected' | number;

// 값이 있으면 다음 저장이나 발행 요청 하나가 이것이 끝날 때까지 기다린다.
let nextWriteGate: Promise<LostResponse | void> | undefined;
// 값이 있으면 다음 저장이나 발행 요청 하나를 서버가 처리한 뒤, 응답이 이것이 끝날 때까지 늦어진다.
let nextWriteResponseGate: Promise<void> | undefined;
// 글의 상태를 묻는 조회도 연결이 끊겨 실패한다.
let isDraftReadFailing = false;
// 앞으로의 BE처럼, 발행된 글을 임시 저장으로 바꾸려 하면 409로 거절한다. 지금 BE는 그대로 바꾼다.
let isRevertToDraftRejected = false;
let currentUser = ME;
// 올리는 이미지는 이것이 끝날 때까지 기다린다.
let uploadGate: Promise<void> | undefined;
// 값이 있으면 다음 임시 저장 글 조회 하나가 이것이 끝날 때까지 기다린다.
let nextDraftReadGate: Promise<void> | undefined;

const POST_COUNTS = { readingMinutes: 1, viewCount: 0, likeCount: 0, commentCount: 0 };

const buildPostDetail = (post: ServerPost): PostDetailResponse => ({
  ...post,
  author: ME,
  coauthors: [],
  category: { id: 'category-id', name: post.categoryPath, path: post.categoryPath, depth: 1, postCount: 0 },
  tags: post.tags.map((name) => ({ id: name, name })),
  ...POST_COUNTS,
  likeStatus: 'NONE',
  isRead: false,
  canEdit: true,
  canDelete: true,
  attachmentPresignedUrls: [],
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
});

const readServerData = (path: string) => {
  if (path === '/api/users/me') return currentUser;
  if (path === '/api/posts/drafts') {
    const drafts = serverPosts.filter(({ status }) => status === 'DRAFT');
    return { content: drafts.map((draft) => ({ ...draft, contentPreview: draft.content })), hasNext: false };
  }

  if (!path.startsWith('/api/posts/drafts/')) return [];

  const post = serverPosts.find(({ id }) => path === `/api/posts/drafts/${id}`);
  return post && buildPostDetail(post);
};

// BE처럼 고칠 때 보내지 않은 항목은 그대로 두고, 제목이나 본문이 빈 글은 발행하지 않는다.
const writeServerPost = (method: string, path: string, request: CreatePostRequest) => {
  const id = method === 'POST' ? `new-post-${serverPosts.length}` : path.replace('/api/posts/', '');
  const { categoryPath, content, status, tags, thumbnailAttachmentId, title } = {
    ...serverPosts.find((post) => post.id === id),
    ...request,
  } as ServerPost;
  if (status !== 'DRAFT' && (!title.trim() || !content.trim())) return undefined;

  serverPosts = [
    ...serverPosts.filter((post) => post.id !== id),
    { id, categoryPath, content, status, tags, thumbnailAttachmentId, title },
  ];

  return { id };
};

const buildResponse = (status: number, data?: unknown, customStatusCode?: number) =>
  ({
    ok: status === 200,
    status,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ data, status: customStatusCode }),
  }) as unknown as Response;

const respond = async (url: Parameters<typeof fetch>[0], init?: RequestInit) => {
  const { pathname: path } = new URL(String(url), 'https://api.example.com');
  const method = init?.method ?? 'GET';
  if (method === 'GET') {
    if (path.startsWith('/api/posts/drafts/')) {
      const gate = nextDraftReadGate;
      nextDraftReadGate = undefined;
      await gate;
      if (isDraftReadFailing) throw new TypeError('Failed to fetch');
    }
    const data = readServerData(path);
    return buildResponse(data ? 200 : 404, data);
  }
  if (method === 'PUT') {
    await uploadGate;
    return buildResponse(200);
  }
  if (path === '/api/attachments/presigned-url') {
    return buildResponse(200, { attachmentId: IMAGE_ID, presignedUrl: UPLOAD_URL });
  }

  if (!path.startsWith('/api/posts')) return buildResponse(200, []);

  const gate = nextWriteGate;
  nextWriteGate = undefined;
  const aborting = Promise.withResolvers<never>();
  init?.signal?.addEventListener('abort', () => aborting.reject(init.signal?.reason));
  if (init?.signal?.aborted) throw init.signal.reason;
  let lostResponse: LostResponse | void;
  try {
    lostResponse = await Promise.race([gate, aborting.promise]);
  } catch (error) {
    if (init?.signal?.aborted || error instanceof TypeError) throw error;
    return buildResponse((error as Error).cause as number);
  }

  const isDeletedPost = method === 'PATCH' && !serverPosts.some(({ id }) => path === `/api/posts/${id}`);
  if (isDeletedPost) return buildResponse(404);

  const request: CreatePostRequest = JSON.parse(String(init?.body));
  const isPublishedPost = serverPosts.some(({ id, status }) => path === `/api/posts/${id}` && status !== 'DRAFT');
  if (isRevertToDraftRejected && isPublishedPost && request.status === 'DRAFT') {
    return buildResponse(409, undefined, 2016);
  }

  const writtenPost = writeServerPost(method, path, request);
  const responseGate = nextWriteResponseGate;
  nextWriteResponseGate = undefined;
  await Promise.race([responseGate, aborting.promise]);
  if (lostResponse === 'disconnected') throw new TypeError('Failed to fetch');
  if (lostResponse) return buildResponse(lostResponse);

  return buildResponse(writtenPost ? 200 : 400, writtenPost);
};

const holdNextWrite = () => {
  const { promise, reject, resolve } = Promise.withResolvers<LostResponse | void>();
  nextWriteGate = promise;

  return {
    // 500은 저장이 끝난 뒤에도 오므로, 서버가 저장하지 않은 것이 확실한 거절은 4xx로 답한다.
    fail: (status = 400) => act(async () => reject(new Error('요청 실패', { cause: status }))),
    failBeforeServer: () => act(async () => reject(new TypeError('Failed to fetch'))),
    finish: () => act(async () => resolve()),
    finishWithLostResponse: (lostResponse: LostResponse = 'disconnected') => act(async () => resolve(lostResponse)),
  };
};

const holdNextWriteResponse = () => {
  const { promise, resolve } = Promise.withResolvers<void>();
  nextWriteResponseGate = promise;

  return { finish: () => act(async () => resolve()) };
};

const holdNextDraftRead = () => {
  const { promise, resolve } = Promise.withResolvers<void>();
  nextDraftReadGate = promise;

  return { finish: () => act(async () => resolve()) };
};

const holdUpload = () => {
  const { promise, reject, resolve } = Promise.withResolvers<void>();
  uploadGate = promise;

  return {
    fail: () => act(async () => reject(new Error('올리기 실패'))),
    finish: () => act(async () => resolve()),
  };
};

// Next.js가 바뀐 주소를 useSearchParams에 알리는 일을 대신한다.
const changeAddress = (address: string) =>
  act(async () => {
    mockMoveTo(address);
    mockAddress.searchParams = new URLSearchParams(window.location.search);
    mockAddress.listeners.forEach((listener) => listener());
  });

// 첫 저장이 history로 직접 바꾼 주소도 Next.js처럼 알린다.
const notifyReplacedAddress = () => changeAddress(`${window.location.pathname}${window.location.search}`);

// 실제 앱은 한 번 읽은 글을 1분 동안 다시 읽지 않는다.
const APP_STALE_TIME_MS = 60_000;

const openWriteView = async (address: string, { staleTime = 0 } = {}) => {
  await changeAddress(address);

  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 0, staleTime } } });
  const renderPage = (page: React.ReactNode) => (
    <QueryClientProvider client={queryClient}>
      <ModalProvider>
        {page}
        <Toaster />
      </ModalProvider>
    </QueryClientProvider>
  );
  const { rerender } = render(renderPage(<PostWriteView />));

  // 확인 창을 그리는 ModalProvider는 화면을 옮겨도 남는다.
  return {
    queryClient,
    moveToDraftList: async () => {
      rerender(renderPage(<p>임시 저장 목록</p>));
      await changeAddress('/write/drafts');
    },
    moveToWriteView: async (nextAddress: string) => {
      await changeAddress(nextAddress);
      rerender(renderPage(<PostWriteView />));
    },
  };
};

type WritePage = Awaited<ReturnType<typeof openWriteView>>;

const getWriteRequests = () =>
  jest
    .mocked(global.fetch)
    .mock.calls.map(([url, init]) => ({
      method: init?.method ?? 'GET',
      path: new URL(String(url), 'https://api.example.com').pathname,
    }))
    .filter(({ method }) => method !== 'GET');

const getDraftAddress = ({ id }: ServerPost) => `/write?draftId=${id}`;
const findBodyField = () => screen.findByPlaceholderText('내용을 입력해주세요');

const writeNewPost = async (user: User) => {
  await user.type(await findBodyField(), '새 글의 본문');
  await user.type(screen.getByPlaceholderText('제목을 입력해주세요'), '새 글');
  await user.type(screen.getByRole('textbox', { name: /^카테고리/ }), 'database');
};

const openPublishConfirm = async (user: User) => {
  await user.click(screen.getByRole('button', { name: '발행하기' }));
  await screen.findByText('게시물을 발행할까요?');
};

const confirmPublish = async (user: User) => {
  await user.click(screen.getAllByRole('button', { name: '발행하기' }).at(-1)!);
};

const typeBehindConfirm = async (user: User, text: string) => {
  await user.type(await findBodyField(), text);
};

// 실제 사용자처럼 누르고 자판을 쳐서 지운다. user.clear는 막힌 칸이면 오류를 낸다.
const eraseWithKeyboard = async (user: User, field: HTMLElement) => {
  await user.click(field);
  await user.keyboard('{Control>}a{/Control}{Backspace}');
};

const selectImage = async (label = '이미지') => {
  const imageInput = screen.getByLabelText(label);
  const image = new File(['image'], '사진.png', { type: 'image/png' });
  await act(async () => fireEvent.change(imageInput, { target: { files: [image] } }));
};

// 저장하지 않은 내용이 있으면, 탭을 닫을 때 브라우저가 묻게 한다.
const hasUnsavedWarning = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));

const queryConfirm = () => screen.queryByText('게시물을 발행할까요?');
const advance = (delayMs = 1000) => act(() => jest.advanceTimersByTimeAsync(delayMs));
const waitForRequests = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)));
const waitForPublishedAddress = () => waitFor(() => expect(window.location.pathname).toMatch(/^\/posts\//));

describe('발행 확인 창에서 발행되는 글', () => {
  beforeAll(() => {
    window.matchMedia = jest.fn().mockReturnValue({
      matches: false,
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
    });
  });

  beforeEach(() => {
    // 지우지 않으면 앞 테스트의 토스트가 다시 보인다.
    toast.dismiss();
    serverPosts = [DRAFT_A, DRAFT_B];
    nextWriteGate = undefined;
    uploadGate = undefined;
    nextDraftReadGate = undefined;
    nextWriteResponseGate = undefined;
    isDraftReadFailing = false;
    isRevertToDraftRejected = false;
    currentUser = ME;
    global.fetch = jest.fn(respond);
  });

  afterEach(() => {
    jest.useRealTimers();
    global.fetch = originalFetch;
  });

  describe('창을 연 채 화면을 떠났을 때', () => {
    it('글B의 창을 연 채 글A로 돌아가 발행하면, 글B가 발행되고 글A는 그대로다', async () => {
      const user = userEvent.setup();
      const { moveToDraftList, moveToWriteView } = await openWriteView(getDraftAddress(DRAFT_B));
      expect(await screen.findByDisplayValue('글B')).toBeInTheDocument();
      await openPublishConfirm(user);

      await moveToDraftList();
      await moveToWriteView(getDraftAddress(DRAFT_A));
      expect(await screen.findByDisplayValue('글A')).toBeInTheDocument();
      await confirmPublish(user);
      await waitForPublishedAddress();

      expect(serverPosts).toEqual([DRAFT_A, PUBLISHED_B]);
    });

    it('글B의 창을 연 채 목록으로 돌아가 발행하면, 글B가 발행되고 같은 글이 더 생기지 않는다', async () => {
      const user = userEvent.setup();
      const { moveToDraftList } = await openWriteView(getDraftAddress(DRAFT_B));
      expect(await screen.findByDisplayValue('글B')).toBeInTheDocument();
      await openPublishConfirm(user);

      await moveToDraftList();
      await confirmPublish(user);
      await waitForPublishedAddress();

      expect(serverPosts).toEqual([DRAFT_A, PUBLISHED_B]);
    });

    it('떠나기 직전까지 고친 글B의 내용이 발행되고, 새로 연 편집기에 쓴 내용은 섞이지 않는다', async () => {
      const user = userEvent.setup();
      const { moveToDraftList, moveToWriteView } = await openWriteView(getDraftAddress(DRAFT_B));
      expect(await screen.findByDisplayValue('글B')).toBeInTheDocument();
      await openPublishConfirm(user);
      await typeBehindConfirm(user, ' 고침');

      await moveToDraftList();
      await moveToWriteView('/write');
      await writeNewPost(user);
      await confirmPublish(user);
      await waitForPublishedAddress();

      expect(serverPosts).toEqual([DRAFT_A, { ...PUBLISHED_B, content: '글B의 본문 고침' }]);
    });

    it('글B를 발행하는 동안 목록으로 돌아갔는데 실패하면, 알림이 뜨고 다시 누를 때 글B가 발행된다', async () => {
      const user = userEvent.setup();
      const { moveToDraftList } = await openWriteView(getDraftAddress(DRAFT_B));
      expect(await screen.findByDisplayValue('글B')).toBeInTheDocument();
      await openPublishConfirm(user);
      const publishing = holdNextWrite();
      await confirmPublish(user);

      await moveToDraftList();
      await publishing.fail();
      expect(await screen.findByText(PUBLISH_FAILED_MESSAGE)).toBeInTheDocument();
      expect(serverPosts).toEqual([DRAFT_A, DRAFT_B]);
      await confirmPublish(user);
      await waitForPublishedAddress();

      expect(serverPosts).toEqual([DRAFT_A, PUBLISHED_B]);
    });

    it('저장한 적 없는 새 글을 발행하는 동안 떠났는데 실패하면, 알림이 뜨고 다시 누를 때 새 글 하나가 발행된다', async () => {
      const user = userEvent.setup();
      const { moveToDraftList } = await openWriteView('/write');
      await writeNewPost(user);
      await openPublishConfirm(user);
      const publishing = holdNextWrite();
      await confirmPublish(user);

      await moveToDraftList();
      await publishing.fail();
      expect(await screen.findByText(PUBLISH_FAILED_MESSAGE)).toBeInTheDocument();
      await confirmPublish(user);
      await waitForPublishedAddress();

      expect(serverPosts).toEqual([DRAFT_A, DRAFT_B, expect.objectContaining(NEW_POST)]);
    });

    it('새 글을 발행하는 동안 목록으로 돌아가도, 발행이 끝나면 글 목록을 새로 불러오게 한다', async () => {
      const user = userEvent.setup();
      const { moveToDraftList, queryClient } = await openWriteView('/write');
      queryClient.setQueryData(getPostListQueryKey(), []);
      await writeNewPost(user);
      await openPublishConfirm(user);
      const publishing = holdNextWrite();
      await confirmPublish(user);

      await moveToDraftList();
      expect(queryClient.getQueryState(getPostListQueryKey())?.isInvalidated).toBe(false);
      await publishing.finish();

      await waitFor(() => expect(queryClient.getQueryState(getPostListQueryKey())?.isInvalidated).toBe(true));
    });

    it.each([
      ['글자만 있는', '글B의 본문'],
      ['이미지가 있는', IMAGE_MARKDOWN],
    ])('떠난 사이 %s 글B가 지워졌어도, 창에 남은 내용을 새 글로 발행할 수 있다', async (_, content) => {
      const user = userEvent.setup();
      serverPosts = [DRAFT_A, { ...DRAFT_B, content }];
      const { moveToDraftList } = await openWriteView(getDraftAddress(DRAFT_B));
      expect(await screen.findByDisplayValue('글B')).toBeInTheDocument();
      await openPublishConfirm(user);

      await moveToDraftList();
      serverPosts = [DRAFT_A];
      await confirmPublish(user);
      await waitForRequests();
      // 지워진 것을 첫 발행에서 알게 되면 알림이 뜨고 창이 남는다.
      if (screen.queryByText(PUBLISH_FAILED_MESSAGE)) await confirmPublish(user);
      await waitForPublishedAddress();

      const publishedNewPost = { title: '글B', content, status: 'PUBLISHED' };
      expect(serverPosts).toEqual([DRAFT_A, expect.objectContaining(publishedNewPost)]);
    });
  });

  describe('편집기가 닫히지 않은 채 주소만 글A로 바뀌었을 때', () => {
    it('새 글의 창을 연 뒤에 바뀌었어도, 새 글이 발행되고 글A는 그대로다', async () => {
      const user = userEvent.setup();
      await openWriteView('/write');
      await writeNewPost(user);
      await openPublishConfirm(user);

      await changeAddress(getDraftAddress(DRAFT_A));
      await confirmPublish(user);
      await waitForPublishedAddress();

      expect(serverPosts).toEqual([DRAFT_A, DRAFT_B, expect.objectContaining(NEW_POST)]);
    });

    it('고치지 않은 글B의 창을 연 뒤에 바뀌었어도, 글B가 발행되고 글A는 그대로다', async () => {
      const user = userEvent.setup();
      await openWriteView(getDraftAddress(DRAFT_B));
      expect(await screen.findByDisplayValue('글B')).toBeInTheDocument();
      await openPublishConfirm(user);

      await changeAddress(getDraftAddress(DRAFT_A));
      expect(await screen.findByDisplayValue('글A')).toBeInTheDocument();
      await confirmPublish(user);
      await waitForPublishedAddress();

      expect(serverPosts).toEqual([DRAFT_A, PUBLISHED_B]);
    });

    it('화면에 남은 새 글의 창을 그 뒤에 열어도, 새 글이 발행되고 글A는 그대로다', async () => {
      const user = userEvent.setup();
      await openWriteView('/write');
      await writeNewPost(user);

      await changeAddress(getDraftAddress(DRAFT_A));
      expect(await screen.findByDisplayValue('새 글의 본문')).toBeInTheDocument();
      await openPublishConfirm(user);
      await confirmPublish(user);
      await waitForPublishedAddress();

      expect(serverPosts).toEqual([DRAFT_A, DRAFT_B, expect.objectContaining(NEW_POST)]);
    });

    it('화면에 남은 글B의 고친 내용은 글B에 자동 저장되고 글A는 그대로다', async () => {
      jest.useFakeTimers();
      const user = userEvent.setup({ delay: null });
      await openWriteView(getDraftAddress(DRAFT_B));
      expect(await screen.findByDisplayValue('글B')).toBeInTheDocument();
      await user.type(await findBodyField(), ' 고침');

      await changeAddress(getDraftAddress(DRAFT_A));
      await act(() => jest.advanceTimersByTimeAsync(AUTO_SAVE_DELAY_MS));

      expect(serverPosts).toEqual([DRAFT_A, { ...DRAFT_B, content: '글B의 본문 고침' }]);
    });
  });

  describe('창을 연 뒤 편집기의 내용이 바뀌었을 때', () => {
    it('자동 저장이 돌기 전에 발행하면, 바뀐 내용으로 새 글 하나가 발행된다', async () => {
      const user = userEvent.setup();
      await openWriteView('/write');
      await writeNewPost(user);
      await openPublishConfirm(user);
      await typeBehindConfirm(user, '!');

      await confirmPublish(user);
      await waitForPublishedAddress();

      expect(serverPosts).toEqual([
        DRAFT_A,
        DRAFT_B,
        expect.objectContaining({ ...NEW_POST, content: '새 글의 본문!' }),
      ]);
    });

    it('첫 자동 저장이 끝나기 전에 발행하면, 바뀐 내용으로 새 글 하나가 발행된 채로 남는다', async () => {
      jest.useFakeTimers();
      const user = userEvent.setup({ delay: null });
      await openWriteView('/write');
      await writeNewPost(user);
      await openPublishConfirm(user);
      await typeBehindConfirm(user, '!');
      const autoSaving = holdNextWrite();
      await act(() => jest.advanceTimersByTimeAsync(AUTO_SAVE_DELAY_MS));

      await confirmPublish(user);
      await autoSaving.finish();
      await act(() => jest.advanceTimersByTimeAsync(1000));

      expect(serverPosts).toEqual([
        DRAFT_A,
        DRAFT_B,
        expect.objectContaining({ ...NEW_POST, content: '새 글의 본문!' }),
      ]);
    });

    it('첫 자동 저장이 실패한 뒤 발행해도, 바뀐 내용으로 새 글 하나가 발행된다', async () => {
      jest.useFakeTimers();
      const user = userEvent.setup({ delay: null });
      await openWriteView('/write');
      await writeNewPost(user);
      await openPublishConfirm(user);
      await typeBehindConfirm(user, '!');
      const autoSaving = holdNextWrite();
      await act(() => jest.advanceTimersByTimeAsync(AUTO_SAVE_DELAY_MS));
      await autoSaving.fail();

      await confirmPublish(user);
      await act(() => jest.advanceTimersByTimeAsync(1000));

      expect(serverPosts).toEqual([
        DRAFT_A,
        DRAFT_B,
        expect.objectContaining({ ...NEW_POST, content: '새 글의 본문!' }),
      ]);
    });

    it('첫 자동 저장이 끝난 뒤 더 고치고 발행하면, 마지막 내용으로 새 글 하나가 발행된다', async () => {
      jest.useFakeTimers();
      const user = userEvent.setup({ delay: null });
      await openWriteView('/write');
      await writeNewPost(user);
      await openPublishConfirm(user);
      await typeBehindConfirm(user, '!');
      await act(() => jest.advanceTimersByTimeAsync(AUTO_SAVE_DELAY_MS));
      await notifyReplacedAddress();
      await typeBehindConfirm(user, '!');

      await confirmPublish(user);
      await act(() => jest.advanceTimersByTimeAsync(1000));

      expect(serverPosts).toEqual([
        DRAFT_A,
        DRAFT_B,
        expect.objectContaining({ ...NEW_POST, content: '새 글의 본문!!' }),
      ]);
    });

    it('글B의 자동 저장이 끝나기 전에 발행하면, 바뀐 내용으로 발행된 채로 남는다', async () => {
      jest.useFakeTimers();
      const user = userEvent.setup({ delay: null });
      await openWriteView(getDraftAddress(DRAFT_B));
      expect(await screen.findByDisplayValue('글B')).toBeInTheDocument();
      await openPublishConfirm(user);
      await typeBehindConfirm(user, ' 고침');
      const autoSaving = holdNextWrite();
      await act(() => jest.advanceTimersByTimeAsync(AUTO_SAVE_DELAY_MS));

      await confirmPublish(user);
      await act(() => jest.advanceTimersByTimeAsync(1000));
      await autoSaving.finish();
      await act(() => jest.advanceTimersByTimeAsync(1000));

      expect(serverPosts).toEqual([DRAFT_A, { ...PUBLISHED_B, content: '글B의 본문 고침' }]);
    });

    it.each([
      ['제목을', () => screen.getByPlaceholderText('제목을 입력해주세요'), '제목을 입력해주세요.'],
      ['본문을', () => screen.getByPlaceholderText('내용을 입력해주세요'), '본문을 입력해주세요.'],
      ['카테고리를', () => screen.getByRole('textbox', { name: /^카테고리/ }), '카테고리를 입력해주세요.'],
    ])('%s 비우고 발행하면, 발행되지 않고 안내가 뜨며 창과 나머지 내용이 남는다', async (_, getField, message) => {
      const user = userEvent.setup();
      await openWriteView('/write');
      await writeNewPost(user);
      await openPublishConfirm(user);
      const field = getField();
      await user.clear(field);

      await confirmPublish(user);
      await waitForRequests();

      expect(screen.getByText(message)).toBeInTheDocument();
      expect(screen.getByText('게시물을 발행할까요?')).toBeInTheDocument();
      expect(serverPosts).toEqual([DRAFT_A, DRAFT_B]);
      const remainingValues = ['새 글', '새 글의 본문', 'database'].filter((value) =>
        screen.queryByDisplayValue(value),
      );
      expect(remainingValues).toHaveLength(2);
    });
  });

  describe('자동 저장의 응답이 늦을 때', () => {
    const openConfirmWhileAutoSaving = async (user: User, address: string) => {
      await openWriteView(address);
      if (address === '/write') await writeNewPost(user);
      else expect(await screen.findByDisplayValue('글B')).toBeInTheDocument();
      await openPublishConfirm(user);
      await typeBehindConfirm(user, '!');
      const autoSaving = holdNextWrite();
      await act(() => jest.advanceTimersByTimeAsync(AUTO_SAVE_DELAY_MS));

      return autoSaving;
    };
    const publishedNewPost = expect.objectContaining({ ...NEW_POST, content: '새 글의 본문!' });
    const slowSaveCases = [
      { name: '새 글', address: '/write', publishedPosts: [DRAFT_A, DRAFT_B, publishedNewPost] },
      {
        name: '글B',
        address: getDraftAddress(DRAFT_B),
        publishedPosts: [DRAFT_A, { ...PUBLISHED_B, content: '글B의 본문!' }],
      },
    ];

    beforeEach(() => {
      jest.useFakeTimers();
    });

    it.each(['자동 저장', '임시저장'])('발행을 누르지 않으면, 오래 걸리는 %s도 끊기지 않고 저장된다', async (save) => {
      const user = userEvent.setup({ delay: null });
      await openWriteView('/write');
      await writeNewPost(user);
      const saving = holdNextWrite();
      if (save === '임시저장') await user.click(screen.getByRole('button', { name: '임시저장' }));
      await act(() => jest.advanceTimersByTimeAsync(AUTO_SAVE_DELAY_MS + PUBLISH_WAIT_LIMIT_MS * 4));
      expect(serverPosts).toEqual([DRAFT_A, DRAFT_B]);

      await saving.finish();

      expect(serverPosts).toEqual([DRAFT_A, DRAFT_B, expect.objectContaining({ ...NEW_POST, status: 'DRAFT' })]);
    });

    it.each(slowSaveCases)(
      '오래 걸리던 $name의 저장이 누른 때부터 15초 안에 끝나면, 기다렸다가 글 하나만 발행된다',
      async ({ address, publishedPosts }) => {
        const user = userEvent.setup({ delay: null });
        const autoSaving = await openConfirmWhileAutoSaving(user, address);
        await act(() => jest.advanceTimersByTimeAsync(PUBLISH_WAIT_LIMIT_MS * 2));

        await confirmPublish(user);
        await act(() => jest.advanceTimersByTimeAsync(PUBLISH_WAIT_LIMIT_MS - 1000));
        const waitingPosts = serverPosts;
        await autoSaving.finish();
        await act(() => jest.advanceTimersByTimeAsync(AUTO_SAVE_DELAY_MS));

        expect(serverPosts).toEqual(publishedPosts);
        expect(waitingPosts).toEqual([DRAFT_A, DRAFT_B]);
      },
    );

    it.each(slowSaveCases)(
      '$name의 저장이 누른 때부터 15초 안에 끝나지 않으면, 발행하지 않고 알리며, 저장이 끝난 뒤 다시 누르면 글 하나만 발행된다',
      async ({ address, publishedPosts }) => {
        const user = userEvent.setup({ delay: null });
        const autoSaving = await openConfirmWhileAutoSaving(user, address);

        await confirmPublish(user);
        await advance(PUBLISH_WAIT_LIMIT_MS + 1000);
        expect(screen.getByText(SAVE_PENDING_MESSAGE)).toBeInTheDocument();
        expect(getWriteRequests()).toHaveLength(1);
        expect(serverPosts).toEqual([DRAFT_A, DRAFT_B]);
        await autoSaving.finish();
        await advance(AUTO_SAVE_DELAY_MS);
        expect(serverPosts.at(-1)).toMatchObject({ content: expect.stringMatching(/!$/), status: 'DRAFT' });
        await confirmPublish(user);
        await advance();

        expect(serverPosts).toEqual(publishedPosts);
        expect(window.location.pathname).toBe(`/posts/${serverPosts.at(-1)!.id}`);
      },
    );

    it.each(slowSaveCases)(
      '$name의 저장을 서버가 처리하고 응답만 15초 넘게 늦으면, 글이 더 생기지 않고, 응답이 온 뒤 다시 누르면 그 글이 발행된다',
      async ({ address, publishedPosts }) => {
        const user = userEvent.setup({ delay: null });
        const autoSaving = await openConfirmWhileAutoSaving(user, address);
        const savingResponse = holdNextWriteResponse();
        await autoSaving.finish();

        await confirmPublish(user);
        await advance(PUBLISH_WAIT_LIMIT_MS * 2);
        await confirmPublish(user);
        await advance(PUBLISH_WAIT_LIMIT_MS * 2);
        expect(serverPosts).toHaveLength(publishedPosts.length);
        expect(serverPosts.at(-1)).toMatchObject({ status: 'DRAFT' });
        await savingResponse.finish();
        await advance(AUTO_SAVE_DELAY_MS);
        expect(serverPosts.at(-1)).toMatchObject({ status: 'DRAFT' });
        await confirmPublish(user);
        await advance();

        expect(serverPosts).toEqual(publishedPosts);
      },
    );

    it.each(slowSaveCases)(
      '$name의 저장을 기다리다 발행을 그만둔 뒤 저장이 거절되면, 다시 임시 저장되고 또 눌러도 글 하나만 발행된다',
      async ({ address, publishedPosts }) => {
        const user = userEvent.setup({ delay: null });
        const autoSaving = await openConfirmWhileAutoSaving(user, address);
        await confirmPublish(user);
        await advance(PUBLISH_WAIT_LIMIT_MS);
        await autoSaving.fail();

        await advance(AUTO_SAVE_DELAY_MS);
        expect(serverPosts.at(-1)).toMatchObject({ content: expect.stringMatching(/!$/), status: 'DRAFT' });
        await confirmPublish(user);
        await advance();

        expect(serverPosts).toEqual(publishedPosts);
      },
    );
  });

  describe('발행을 누른 뒤 편집기를 더 고치려 할 때', () => {
    it('발행이 끝나 글 화면으로 옮겨질 때까지 제목과 본문에 들어가지 않고, 확인한 내용만 한 번 발행된다', async () => {
      jest.useFakeTimers();
      const user = userEvent.setup({ delay: null });
      await openWriteView('/write');
      await writeNewPost(user);
      await openPublishConfirm(user);
      const publishing = holdNextWrite();
      const titleField = screen.getByPlaceholderText('제목을 입력해주세요');
      const bodyField = await findBodyField();

      await confirmPublish(user);
      await user.type(titleField, '!');
      await user.type(bodyField, '!');
      expect(titleField).toHaveValue('새 글');
      expect(bodyField).toHaveValue('새 글의 본문');
      await act(() => jest.advanceTimersByTimeAsync(AUTO_SAVE_DELAY_MS));
      await publishing.finish();
      await act(() => jest.advanceTimersByTimeAsync(1000));
      expect(`${window.location.pathname}${window.location.search}`).toBe(`/posts/${serverPosts.at(-1)!.id}`);
      // 다음 화면을 불러오는 동안에는 편집기가 아직 보인다.
      await user.type(bodyField, '!');
      await act(() => jest.advanceTimersByTimeAsync(AUTO_SAVE_DELAY_MS));

      expect(bodyField).toHaveValue('새 글의 본문');
      expect(serverPosts).toEqual([DRAFT_A, DRAFT_B, expect.objectContaining(NEW_POST)]);
      expect(getWriteRequests()).toEqual([{ method: 'POST', path: '/api/posts' }]);
    });

    it.each([
      ['제목을', (user: User) => eraseWithKeyboard(user, screen.getByPlaceholderText('제목을 입력해주세요'))],
      ['본문을', (user: User) => eraseWithKeyboard(user, screen.getByPlaceholderText('내용을 입력해주세요'))],
      ['카테고리를', (user: User) => eraseWithKeyboard(user, screen.getByRole('textbox', { name: /^카테고리/ }))],
      ['태그를', (user: User) => user.click(screen.getByRole('button', { name: 'kotlin 태그 삭제' }))],
    ])('%s 비우려 해도 비워지지 않고, 발행한 글 하나가 그대로 있다', async (_, clearField) => {
      jest.useFakeTimers();
      const user = userEvent.setup({ delay: null });
      await openWriteView('/write');
      await writeNewPost(user);
      await user.type(screen.getByRole('textbox', { name: '태그' }), 'kotlin{Enter}');
      await openPublishConfirm(user);
      const publishing = holdNextWrite();
      await confirmPublish(user);
      await clearField(user);

      const remainingValues = ['새 글', '새 글의 본문', 'database'].filter((value) =>
        screen.queryByDisplayValue(value),
      );
      expect(remainingValues).toHaveLength(3);
      expect(screen.getByRole('button', { name: 'kotlin 태그 삭제' })).toBeInTheDocument();
      await act(() => jest.advanceTimersByTimeAsync(AUTO_SAVE_DELAY_MS));
      await publishing.finish();
      await act(() => jest.advanceTimersByTimeAsync(1000));

      const publishedNewPost = { ...NEW_POST, categoryPath: 'database', tags: ['kotlin'] };
      expect(serverPosts).toEqual([DRAFT_A, DRAFT_B, expect.objectContaining(publishedNewPost)]);
      expect(getWriteRequests()).toEqual([{ method: 'POST', path: '/api/posts' }]);
    });

    it('비공개로 발행하는 동안 입력해도 들어가지 않고, 발행을 누르기 전까지 고친 내용만 비공개로 발행된 채로 남는다', async () => {
      jest.useFakeTimers();
      const user = userEvent.setup({ delay: null });
      await openWriteView(getDraftAddress(DRAFT_B));
      expect(await screen.findByDisplayValue('글B')).toBeInTheDocument();
      await openPublishConfirm(user);
      await user.click(screen.getByRole('button', { name: /^비공개/ }));
      await typeBehindConfirm(user, ' 고침');
      const publishing = holdNextWrite();
      await confirmPublish(user);
      await typeBehindConfirm(user, '?');
      expect(await findBodyField()).toHaveValue('글B의 본문 고침');

      await act(() => jest.advanceTimersByTimeAsync(AUTO_SAVE_DELAY_MS));
      await publishing.finish();
      await act(() => jest.advanceTimersByTimeAsync(1000));

      expect(serverPosts).toEqual([DRAFT_A, { ...DRAFT_B, content: '글B의 본문 고침', status: 'PRIVATE' }]);
      expect(getWriteRequests()).toHaveLength(1);
    });

    it('앞선 자동 저장을 기다리는 동안에도 들어가지 않고, 발행을 누르기 전까지 고친 내용만 발행된다', async () => {
      jest.useFakeTimers();
      const user = userEvent.setup({ delay: null });
      await openWriteView('/write');
      await writeNewPost(user);
      await openPublishConfirm(user);
      await typeBehindConfirm(user, '!');
      const autoSaving = holdNextWrite();
      await act(() => jest.advanceTimersByTimeAsync(AUTO_SAVE_DELAY_MS));

      await confirmPublish(user);
      await typeBehindConfirm(user, '?');
      expect(await findBodyField()).toHaveValue('새 글의 본문!');
      await autoSaving.finish();
      await act(() => jest.advanceTimersByTimeAsync(AUTO_SAVE_DELAY_MS));

      const publishedNewPost = expect.objectContaining({ ...NEW_POST, content: '새 글의 본문!' });
      expect(serverPosts).toEqual([DRAFT_A, DRAFT_B, publishedNewPost]);
      expect(getWriteRequests()).toEqual([
        { method: 'POST', path: '/api/posts' },
        { method: 'PATCH', path: `/api/posts/${serverPosts.at(-1)!.id}` },
      ]);
    });

    it('임시저장과 임시저장 목록 버튼을 눌러도 발행만 되고 화면을 떠나지 않는다', async () => {
      const user = userEvent.setup();
      await openWriteView(getDraftAddress(DRAFT_B));
      expect(await screen.findByDisplayValue('글B')).toBeInTheDocument();
      await user.type(await findBodyField(), ' 고침');
      await openPublishConfirm(user);
      const publishing = holdNextWrite();
      await confirmPublish(user);

      await user.click(screen.getByRole('button', { name: '임시저장' }));
      await user.click(screen.getByRole('button', { name: /^임시저장 목록/ }));
      await waitForRequests();
      expect(window.location.pathname).toBe('/write');
      await publishing.finish();
      await waitForPublishedAddress();
      await waitForRequests();

      expect(serverPosts).toEqual([DRAFT_A, { ...PUBLISHED_B, content: '글B의 본문 고침' }]);
      expect(getWriteRequests()).toHaveLength(1);
    });

    it('목록을 거쳐 같은 글을 다시 열어도 들어가지 않고, 발행이 실패하면 다시 고칠 수 있다', async () => {
      const user = userEvent.setup();
      const { moveToDraftList, moveToWriteView } = await openWriteView(getDraftAddress(DRAFT_B));
      expect(await screen.findByDisplayValue('글B')).toBeInTheDocument();
      await openPublishConfirm(user);
      const publishing = holdNextWrite();
      await confirmPublish(user);

      await moveToDraftList();
      await moveToWriteView(getDraftAddress(DRAFT_B));
      expect(await screen.findByDisplayValue('글B')).toBeInTheDocument();
      await typeBehindConfirm(user, ' 고침');
      expect(await findBodyField()).toHaveValue('글B의 본문');
      await publishing.fail();
      expect(await screen.findByText(PUBLISH_FAILED_MESSAGE)).toBeInTheDocument();
      await typeBehindConfirm(user, ' 고침');

      expect(await findBodyField()).toHaveValue('글B의 본문 고침');
    });

    it.each([
      ['목록을 거쳐 새로 연', true],
      ['주소만 바뀌어 열린', false],
    ])('글B를 발행하는 동안에도 %s 글A는 고칠 수 있고 자동 저장된다', async (_, isThroughDraftList) => {
      jest.useFakeTimers();
      const user = userEvent.setup({ delay: null });
      const { moveToDraftList, moveToWriteView } = await openWriteView(getDraftAddress(DRAFT_A));
      expect(await screen.findByDisplayValue('글A')).toBeInTheDocument();
      await changeAddress(getDraftAddress(DRAFT_B));
      expect(await screen.findByDisplayValue('글B')).toBeInTheDocument();
      await openPublishConfirm(user);
      const publishing = holdNextWrite();
      await confirmPublish(user);

      // 글A는 이미 읽어 두어 바로 보인다. 다시 읽은 결과가 오기 전에도 고칠 수 있어야 한다.
      holdNextDraftRead();
      if (isThroughDraftList) await moveToDraftList();
      await (isThroughDraftList ? moveToWriteView : changeAddress)(getDraftAddress(DRAFT_A));
      expect(await screen.findByDisplayValue('글A')).toBeInTheDocument();
      await typeBehindConfirm(user, ' 고침');
      await act(() => jest.advanceTimersByTimeAsync(AUTO_SAVE_DELAY_MS));
      const editedDraftA = { ...DRAFT_A, content: '글A의 본문 고침' };
      expect(serverPosts).toEqual([DRAFT_B, editedDraftA]);
      await publishing.finish();
      await act(() => jest.advanceTimersByTimeAsync(1000));

      expect(serverPosts).toEqual([editedDraftA, PUBLISHED_B]);
    });

    it.each([
      ['창을 열기 전에', false],
      ['창을 연 뒤에', true],
    ])('발행이 실패하면, %s 고친 내용이 임시 저장으로 남는다', async (_, isEditedBehindConfirm) => {
      jest.useFakeTimers();
      const user = userEvent.setup({ delay: null });
      await openWriteView(getDraftAddress(DRAFT_B));
      expect(await screen.findByDisplayValue('글B')).toBeInTheDocument();
      if (!isEditedBehindConfirm) await user.type(await findBodyField(), ' 고침');
      await openPublishConfirm(user);
      if (isEditedBehindConfirm) await typeBehindConfirm(user, ' 고침');
      const publishing = holdNextWrite();
      await confirmPublish(user);
      await act(() => jest.advanceTimersByTimeAsync(AUTO_SAVE_DELAY_MS));
      await publishing.fail();
      await act(() => jest.advanceTimersByTimeAsync(0));

      expect(screen.getByText(PUBLISH_FAILED_MESSAGE)).toBeInTheDocument();
      expect(screen.queryByText(/^발행됐는지 확인하지 못했어요/)).not.toBeInTheDocument();
      expect(await findBodyField()).toHaveValue('글B의 본문 고침');
      await act(() => jest.advanceTimersByTimeAsync(AUTO_SAVE_DELAY_MS));

      expect(serverPosts).toEqual([DRAFT_A, { ...DRAFT_B, content: '글B의 본문 고침' }]);
    });

    it('발행이 실패한 뒤 다시 누르면, 고친 마지막 내용으로 새 글 하나가 발행된다', async () => {
      const user = userEvent.setup();
      await openWriteView('/write');
      await writeNewPost(user);
      await openPublishConfirm(user);
      const publishing = holdNextWrite();
      await confirmPublish(user);
      await publishing.fail();
      expect(await screen.findByText(PUBLISH_FAILED_MESSAGE)).toBeInTheDocument();
      await typeBehindConfirm(user, '!');

      await confirmPublish(user);
      await waitForPublishedAddress();

      expect(serverPosts).toEqual([
        DRAFT_A,
        DRAFT_B,
        expect.objectContaining({ ...NEW_POST, content: '새 글의 본문!' }),
      ]);
    });
  });

  describe('발행이 실패해 창을 닫았을 때', () => {
    it('본문의 이미지를 찾지 못한 것이면, 이미지를 지우고 다시 발행해도 글이 둘이 되지 않는다', async () => {
      const user = userEvent.setup();
      serverPosts = [DRAFT_A, { ...DRAFT_B, content: IMAGE_MARKDOWN }];
      await openWriteView(getDraftAddress(DRAFT_B));
      expect(await screen.findByDisplayValue('글B')).toBeInTheDocument();
      await openPublishConfirm(user);
      const publishing = holdNextWrite();
      await confirmPublish(user);
      await publishing.fail(404);
      expect(await screen.findByText(PUBLISH_FAILED_MESSAGE)).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: '취소' }));

      await user.clear(await findBodyField());
      await user.type(await findBodyField(), '글B의 본문');
      await openPublishConfirm(user);
      await confirmPublish(user);
      await waitForPublishedAddress();

      expect(serverPosts).toEqual([DRAFT_A, PUBLISHED_B]);
    });

    it('이어서 고친 내용은 임시 저장으로 남고, 다시 발행하면 그 글 하나가 발행된다', async () => {
      jest.useFakeTimers();
      const user = userEvent.setup({ delay: null });
      await openWriteView(getDraftAddress(DRAFT_B));
      expect(await screen.findByDisplayValue('글B')).toBeInTheDocument();
      await openPublishConfirm(user);
      const publishing = holdNextWrite();
      await confirmPublish(user);
      await publishing.fail();
      await act(() => jest.advanceTimersByTimeAsync(1000));
      await user.click(screen.getByRole('button', { name: '취소' }));

      await user.type(await findBodyField(), ' 고침');
      await act(() => jest.advanceTimersByTimeAsync(AUTO_SAVE_DELAY_MS));
      expect(serverPosts).toEqual([DRAFT_A, { ...DRAFT_B, content: '글B의 본문 고침' }]);
      await openPublishConfirm(user);
      await confirmPublish(user);
      await act(() => jest.advanceTimersByTimeAsync(1000));

      expect(serverPosts).toEqual([DRAFT_A, { ...PUBLISHED_B, content: '글B의 본문 고침' }]);
    });
  });

  describe('발행을 서버가 처리했는지 모른 채 실패했을 때', () => {
    const editedPublishedB = { ...PUBLISHED_B, content: '글B의 본문 고침' };

    const openDraftB = async () => {
      isDraftReadFailing = false;
      const page = await openWriteView(getDraftAddress(DRAFT_B), { staleTime: APP_STALE_TIME_MS });
      expect(await screen.findByDisplayValue('글B')).toBeInTheDocument();
      isDraftReadFailing = true;

      return page;
    };

    let page: WritePage;
    const publishEditedB = async (user: User) => {
      page = await openDraftB();
      await user.type(await findBodyField(), ' 고침');
      await openPublishConfirm(user);
      const publishing = holdNextWrite();
      await confirmPublish(user);

      return publishing;
    };

    // 발행의 응답이 끊긴 데 이어, 발행됐는지 묻는 조회도 실패한다.
    beforeEach(() => {
      jest.useFakeTimers();
      isDraftReadFailing = true;
    });

    it.each<[string, LostResponse]>([
      ['응답이 오다 끊기면', 'disconnected'],
      ['서버가 발행을 마친 뒤 500으로 답하면', 500],
      ['중간 서버가 502로 답하면', 502],
      ['중간 서버가 503으로 답하면', 503],
      ['중간 서버가 504로 답하면', 504],
    ])('%s, 발행된 글B를 임시 저장으로 내리지 않고, 남은 내용으로 다시 발행할 수 있다', async (_, lostResponse) => {
      const user = userEvent.setup({ delay: null });
      const publishing = await publishEditedB(user);
      await publishing.finishWithLostResponse(lostResponse);
      await advance(0);
      expect(screen.getByText(PUBLISH_RESULT_UNKNOWN_UNSAVED_MESSAGE)).toBeInTheDocument();
      expect(screen.queryByText(PUBLISH_FAILED_MESSAGE)).not.toBeInTheDocument();

      await advance(AUTO_SAVE_DELAY_MS * 2);
      expect(serverPosts).toEqual([DRAFT_A, editedPublishedB]);
      expect(getWriteRequests()).toHaveLength(1);
      expect(await findBodyField()).toHaveValue('글B의 본문 고침');
      expect(hasUnsavedWarning()).toBe(true);
      expect(screen.getByText(UNSAVED_LABEL)).toBeInTheDocument();
      await confirmPublish(user);
      await advance(1000);

      expect(window.location.pathname).toBe('/posts/draft-b');
      expect(serverPosts).toEqual([DRAFT_A, editedPublishedB]);
    });

    it('창을 연 뒤에 고친 내용이 있어도, 발행된 글B를 임시 저장으로 내리지 않는다', async () => {
      const user = userEvent.setup({ delay: null });
      await openDraftB();
      await openPublishConfirm(user);
      await typeBehindConfirm(user, ' 고침');
      const publishing = holdNextWrite();
      await confirmPublish(user);
      await publishing.finishWithLostResponse();
      await advance(AUTO_SAVE_DELAY_MS * 2);

      expect(serverPosts).toEqual([DRAFT_A, editedPublishedB]);
      expect(await findBodyField()).toHaveValue('글B의 본문 고침');
    });

    it.each([
      ['요청이 서버에 닿지 못했으면', false],
      ['발행이 되돌려진 채 500이 왔으면', true],
    ])('새 글의 %s, 임시 저장 글을 만들지 않고, 다시 누르면 새 글 하나가 발행된다', async (_, isServerError) => {
      const user = userEvent.setup({ delay: null });
      await openWriteView('/write');
      await writeNewPost(user);
      await openPublishConfirm(user);
      const publishing = holdNextWrite();
      await confirmPublish(user);
      await (isServerError ? publishing.fail(500) : publishing.failBeforeServer());
      await advance(0);
      expect(screen.getByText(PUBLISH_RESULT_UNKNOWN_UNSAVED_MESSAGE)).toBeInTheDocument();

      await advance(AUTO_SAVE_DELAY_MS * 2);
      expect(serverPosts).toEqual([DRAFT_A, DRAFT_B]);
      expect(getWriteRequests()).toHaveLength(1);
      expect(await findBodyField()).toHaveValue('새 글의 본문');
      await confirmPublish(user);
      await advance(1000);

      expect(serverPosts).toEqual([DRAFT_A, DRAFT_B, expect.objectContaining(NEW_POST)]);
    });

    it.each<[string, LostResponse]>([
      ['응답만 끊겼으면', 'disconnected'],
      ['500이 왔으면', 500],
    ])('새 글이 발행됐는데 %s, 같은 내용의 임시 저장 글이 더 생기지 않는다', async (_, lostResponse) => {
      const user = userEvent.setup({ delay: null });
      await openWriteView('/write');
      await writeNewPost(user);
      await openPublishConfirm(user);
      const publishing = holdNextWrite();
      await confirmPublish(user);
      await publishing.finishWithLostResponse(lostResponse);
      await advance(AUTO_SAVE_DELAY_MS * 2);

      expect(serverPosts).toEqual([DRAFT_A, DRAFT_B, expect.objectContaining(NEW_POST)]);
      expect(await findBodyField()).toHaveValue('새 글의 본문');
    });

    it('다시 발행한 것이 거절돼도, 먼저 발행됐을 수 있는 글B를 임시 저장으로 내리지 않는다', async () => {
      const user = userEvent.setup({ delay: null });
      const publishing = await publishEditedB(user);
      await publishing.finishWithLostResponse();
      await advance(1000);
      const publishingAgain = holdNextWrite();
      await confirmPublish(user);
      await publishingAgain.fail();
      // 거절된 것은 두 번째이고, 첫 번째가 발행됐는지는 여전히 모른다.
      await advance(0);
      expect(screen.queryByText(PUBLISH_FAILED_MESSAGE)).not.toBeInTheDocument();
      await advance(AUTO_SAVE_DELAY_MS * 2);

      expect(serverPosts).toEqual([DRAFT_A, editedPublishedB]);
      expect(getWriteRequests()).toHaveLength(2);
    });

    it.each([
      ['고치지 않았으면', false],
      ['고친 내용이 이미 자동 저장됐으면', true],
    ])('%s, 저장되지 않았다고 말하지 않는다', async (_, isAutoSaved) => {
      const user = userEvent.setup({ delay: null });
      await openDraftB();
      if (isAutoSaved) await user.type(await findBodyField(), ' 고침');
      await advance(AUTO_SAVE_DELAY_MS);
      await openPublishConfirm(user);
      const publishing = holdNextWrite();
      await confirmPublish(user);
      await publishing.finishWithLostResponse();
      await advance(0);

      expect(screen.getByText(PUBLISH_RESULT_UNKNOWN_MESSAGE)).toBeInTheDocument();
    });

    it.each<[string, (user: User) => Promise<void>]>([
      ['글자를 더 쳐도', async (user) => user.type(await findBodyField(), '!')],
      ['이미지를 올려도', () => selectImage()],
      ['대표 이미지를 바꿔도', () => selectImage('대표 이미지 선택')],
    ])('창을 닫고 %s, 발행된 글B를 임시 저장으로 내리지 않고 저장되지 않았다고 보여 준다', async (_, edit) => {
      const user = userEvent.setup({ delay: null });
      const publishing = await publishEditedB(user);
      await publishing.finishWithLostResponse();
      await advance();
      await user.click(screen.getByRole('button', { name: '취소' }));
      await edit(user);
      // 알림이 사라진 뒤에도 보여야 한다.
      await advance(AUTO_SAVE_DELAY_MS * 3);

      expect(serverPosts).toEqual([DRAFT_A, editedPublishedB]);
      expect(getWriteRequests().filter(({ path }) => path.startsWith('/api/posts'))).toHaveLength(1);
      expect(screen.getByText(UNSAVED_LABEL)).toBeInTheDocument();
      expect(hasUnsavedWarning()).toBe(true);
    });

    it.each([
      ['창을 닫고', false, false],
      ['더 고치고', true, false],
      ['서버가 아직 임시 저장이라고 답했어도', false, true],
    ])('%s 임시저장 목록을 누르면, 저장하지 않고 편집기에 머문다', async (_, isEditedMore, isStillDraft) => {
      const user = userEvent.setup({ delay: null });
      const publishing = await publishEditedB(user);
      isDraftReadFailing = !isStillDraft;
      await (isStillDraft ? publishing.failBeforeServer() : publishing.finishWithLostResponse());
      await advance();
      await user.click(screen.getByRole('button', { name: '취소' }));
      if (isEditedMore) await user.type(await findBodyField(), '!');

      await user.click(screen.getByRole('button', { name: /^임시저장 목록/ }));
      await advance();

      expect(serverPosts).toEqual([DRAFT_A, isStillDraft ? DRAFT_B : editedPublishedB]);
      expect(getWriteRequests()).toHaveLength(1);
      expect(window.location.pathname).toBe('/write');
      expect(await findBodyField()).toHaveValue(isEditedMore ? '글B의 본문 고침!' : '글B의 본문 고침');
      expect(screen.getByText('저장하지 못해 목록을 열 수 없어요. 잠시 후 다시 시도해주세요.')).toBeInTheDocument();
    });

    it.each<[string, LostResponse]>([
      ['응답이 끊긴 뒤', 'disconnected'],
      ['500이 온 뒤', 500],
    ])('%s 서버에 물어 이미 발행된 것을 알면, 발행이 끝난 것으로 보고 글 화면으로 간다', async (_, lostResponse) => {
      const user = userEvent.setup({ delay: null });
      const publishing = await publishEditedB(user);
      isDraftReadFailing = false;
      await publishing.finishWithLostResponse(lostResponse);
      await advance();

      expect(window.location.pathname).toBe('/posts/draft-b');
      expect(screen.queryByText(/^발행됐는지 확인하지 못했어요/)).not.toBeInTheDocument();
      expect(queryConfirm()).not.toBeInTheDocument();
      await advance(AUTO_SAVE_DELAY_MS * 2);
      expect(serverPosts).toEqual([DRAFT_A, editedPublishedB]);
      expect(getWriteRequests()).toHaveLength(1);
    });

    it('500이 온 뒤 서버에 물어 발행이 되돌려진 것을 알면, 발행하지 못했다고 알리고 고친 내용은 임시 저장된다', async () => {
      const user = userEvent.setup({ delay: null });
      const publishing = await publishEditedB(user);
      isDraftReadFailing = false;
      await publishing.fail(500);
      await advance(0);
      expect(screen.getByText(PUBLISH_FAILED_MESSAGE)).toBeInTheDocument();
      expect(serverPosts).toEqual([DRAFT_A, DRAFT_B]);
      await advance(AUTO_SAVE_DELAY_MS);
      expect(serverPosts).toEqual([DRAFT_A, { ...DRAFT_B, content: '글B의 본문 고침' }]);

      await confirmPublish(user);
      await advance();
      expect(serverPosts).toEqual([DRAFT_A, editedPublishedB]);
    });

    it('다시 발행한 것이 500으로 되돌려져도, 먼저 보낸 발행이 늦게 처리될 수 있으므로 저절로 저장하지 않는다', async () => {
      const user = userEvent.setup({ delay: null });
      const publishing = await publishEditedB(user);
      isDraftReadFailing = false;
      await publishing.failBeforeServer();
      await advance();
      const publishingAgain = holdNextWrite();
      await confirmPublish(user);
      await publishingAgain.fail(500);
      await advance();
      // 서버가 먼저 보낸 발행을 이제야 처리한다.
      serverPosts = [DRAFT_A, editedPublishedB];
      await advance(AUTO_SAVE_DELAY_MS * 2);

      expect(serverPosts).toEqual([DRAFT_A, editedPublishedB]);
      expect(getWriteRequests()).toHaveLength(2);
    });

    it.each([
      ['응답이 끊긴 뒤', false],
      ['500이 온 뒤', true],
    ])(
      '%s 서버에 다른 내용으로 발행되어 있으면, 고친 내용을 버리고 글 화면으로 가지 않는다',
      async (_, isServerError) => {
        const user = userEvent.setup({ delay: null });
        const publishing = await publishEditedB(user);
        isDraftReadFailing = false;
        serverPosts = [DRAFT_A, PUBLISHED_B];
        await (isServerError ? publishing.fail(500) : publishing.failBeforeServer());
        await advance(AUTO_SAVE_DELAY_MS * 2);

        expect(window.location.pathname).toBe('/write');
        expect(await findBodyField()).toHaveValue('글B의 본문 고침');
        expect(serverPosts).toEqual([DRAFT_A, PUBLISHED_B]);
      },
    );

    it.each([
      ['응답이 끊긴 뒤', false],
      ['중간 서버가 502로 답한 뒤', true],
    ])(
      '%s 물었을 때 아직 임시 저장이어도, 발행이 늦게 처리될 수 있으므로 저절로 저장하지 않는다',
      async (_, isGatewayError) => {
        const user = userEvent.setup({ delay: null });
        const publishing = await publishEditedB(user);
        isDraftReadFailing = false;
        await (isGatewayError ? publishing.fail(502) : publishing.failBeforeServer());
        await advance();
        expect(screen.getByText(PUBLISH_RESULT_UNKNOWN_UNSAVED_MESSAGE)).toBeInTheDocument();
        // 서버가 먼저 보낸 발행을 이제야 처리한다.
        serverPosts = [DRAFT_A, editedPublishedB];
        await advance(AUTO_SAVE_DELAY_MS * 2);

        expect(serverPosts).toEqual([DRAFT_A, editedPublishedB]);
        expect(getWriteRequests()).toHaveLength(1);
      },
    );

    it.each([
      ['발행된 글이면, 막고 알린다', true],
      ['아직 임시 저장이면, 고친 내용이 저장된다', false],
    ])('"임시저장"을 직접 눌렀을 때 %s', async (_, isPublished) => {
      const user = userEvent.setup({ delay: null });
      const publishing = await publishEditedB(user);
      await (isPublished ? publishing.finishWithLostResponse() : publishing.failBeforeServer());
      await advance();
      await user.click(screen.getByRole('button', { name: '취소' }));
      isDraftReadFailing = false;
      await user.click(screen.getByRole('button', { name: '임시저장' }));
      await advance();

      expect(!!screen.queryByText(ALREADY_PUBLISHED_MESSAGE)).toBe(isPublished);
      expect(!!screen.queryByText(UNSAVED_LABEL)).toBe(isPublished);
      expect(await findBodyField()).toHaveValue('글B의 본문 고침');
      const editedDraftB = { ...DRAFT_B, content: '글B의 본문 고침' };
      expect(serverPosts).toEqual([DRAFT_A, isPublished ? editedPublishedB : editedDraftB]);
    });

    it('직접 누른 "임시저장"이 끝나지 않았으면, 거듭 눌러도 발행하지 않아 늦은 저장이 발행한 글을 내리지 않는다', async () => {
      const user = userEvent.setup({ delay: null });
      const publishing = await publishEditedB(user);
      await publishing.failBeforeServer();
      await advance();
      await user.click(screen.getByRole('button', { name: '취소' }));
      isDraftReadFailing = false;
      const saving = holdNextWrite();
      await user.click(screen.getByRole('button', { name: '임시저장' }));
      await advance();
      // 저장하는 동안 막힌 발행 버튼은 글을 다시 열면 풀린다.
      await page.moveToDraftList();
      await page.moveToWriteView(getDraftAddress(DRAFT_B));
      await advance();

      await openPublishConfirm(user);
      await confirmPublish(user);
      await advance(PUBLISH_WAIT_LIMIT_MS + 1000);
      expect(screen.getByText(SAVE_PENDING_MESSAGE)).toBeInTheDocument();
      await confirmPublish(user);
      await advance(PUBLISH_WAIT_LIMIT_MS / 3);
      expect(getWriteRequests()).toHaveLength(2);
      await saving.finish();
      await advance();

      expect(serverPosts).toEqual([DRAFT_A, editedPublishedB]);
      expect(window.location.pathname).toBe('/posts/draft-b');
    });

    it('"임시저장"을 직접 눌러도 발행됐는지 확인하지 못하면, 저장하지 않는다', async () => {
      const user = userEvent.setup({ delay: null });
      const publishing = await publishEditedB(user);
      await publishing.finishWithLostResponse();
      await advance();
      await user.click(screen.getByRole('button', { name: '취소' }));
      await user.click(screen.getByRole('button', { name: '임시저장' }));
      await advance();

      expect(serverPosts).toEqual([DRAFT_A, editedPublishedB]);
      expect(screen.getByText('임시저장하지 못했어요. 잠시 후 다시 시도해주세요.')).toBeInTheDocument();
    });

    it.each([
      ['창을 연 채', true],
      ['창을 닫고', false],
    ])(
      '%s 다른 글을 거쳐 글B를 다시 열어 고쳐도, 발행된 글B를 임시 저장으로 내리지 않는다',
      async (_, isConfirmOpen) => {
        const user = userEvent.setup({ delay: null });
        const publishing = await publishEditedB(user);
        await publishing.finishWithLostResponse();
        await advance();
        isDraftReadFailing = false;
        if (!isConfirmOpen) await user.click(screen.getByRole('button', { name: '취소' }));

        await page.moveToDraftList();
        await page.moveToWriteView(getDraftAddress(DRAFT_A));
        await advance();
        expect(!!queryConfirm()).toBe(isConfirmOpen);
        await page.moveToDraftList();
        await page.moveToWriteView(getDraftAddress(DRAFT_B));
        await advance();
        expect(queryConfirm()).not.toBeInTheDocument();
        expect(await findBodyField()).toHaveValue('글B의 본문 고침');
        await user.type(await findBodyField(), '!');
        await advance(AUTO_SAVE_DELAY_MS * 2);
        expect(serverPosts).toEqual([DRAFT_A, editedPublishedB]);
        expect(screen.getByText(UNSAVED_LABEL)).toBeInTheDocument();
        await openPublishConfirm(user);
        await confirmPublish(user);
        await advance();

        expect(serverPosts).toEqual([DRAFT_A, { ...PUBLISHED_B, content: '글B의 본문 고침!' }]);
      },
    );
  });

  describe('새 글의 첫 저장이 됐는지 모른 채 실패했을 때', () => {
    const saveNewPostWithLostResponse = async (user: User, isSaved: boolean, isServerError: boolean) => {
      const page = await openWriteView('/write');
      await writeNewPost(user);
      const autoSaving = holdNextWrite();
      await advance(AUTO_SAVE_DELAY_MS);
      if (isSaved) await autoSaving.finishWithLostResponse(isServerError ? 500 : 'disconnected');
      else await (isServerError ? autoSaving.fail(500) : autoSaving.failBeforeServer());

      return page;
    };

    beforeEach(() => {
      jest.useFakeTimers();
    });

    it.each([
      ['저장되고 응답만 끊겼으면', true, false],
      ['서버에 닿지 못했으면', false, false],
      ['저장되고 500이 왔으면', true, true],
      ['저장이 되돌려진 채 500이 왔으면', false, true],
    ])(
      '%s, 저절로 다시 만들지 않고 저장되지 않았다고 보여 주며, 직접 누르면 저장된다',
      async (_, isSaved, isServerError) => {
        const user = userEvent.setup({ delay: null });
        await saveNewPostWithLostResponse(user, isSaved, isServerError);
        await user.type(await findBodyField(), '!');
        await advance(AUTO_SAVE_DELAY_MS * 3);
        expect(getWriteRequests()).toHaveLength(1);
        expect(screen.getByText(UNSAVED_LABEL)).toBeInTheDocument();
        expect(hasUnsavedWarning()).toBe(true);

        await user.click(screen.getByRole('button', { name: '임시저장' }));
        await advance();
        await notifyReplacedAddress();
        expect(screen.queryByText(UNSAVED_LABEL)).not.toBeInTheDocument();
        // 이제 글의 id를 알므로 자동 저장도 다시 돈다.
        await user.type(await findBodyField(), '?');
        await advance(AUTO_SAVE_DELAY_MS);

        expect(serverPosts.at(-1)).toMatchObject({ content: '새 글의 본문!?', status: 'DRAFT' });
        expect(getWriteRequests().map(({ method }) => method)).toEqual(['POST', 'POST', 'PATCH']);
      },
    );

    it('거절된 것이면, 지금처럼 다시 저장해 글 하나가 남는다', async () => {
      const user = userEvent.setup({ delay: null });
      await openWriteView('/write');
      await writeNewPost(user);
      const autoSaving = holdNextWrite();
      await advance(AUTO_SAVE_DELAY_MS);
      await autoSaving.fail();
      await advance(AUTO_SAVE_DELAY_MS);

      expect(serverPosts).toEqual([DRAFT_A, DRAFT_B, expect.objectContaining({ ...NEW_POST, status: 'DRAFT' })]);
    });

    it.each<[string, LostResponse]>([
      ['응답이 끊긴', 'disconnected'],
      ['500이 온', 500],
    ])('발행이 %s 그 저장을 기다리고 있었으면, 발행하지 않고 알리며, 다시 눌러야 발행된다', async (_, lostResponse) => {
      const user = userEvent.setup({ delay: null });
      await openWriteView('/write');
      await writeNewPost(user);
      await openPublishConfirm(user);
      await typeBehindConfirm(user, '!');
      const autoSaving = holdNextWrite();
      await advance(AUTO_SAVE_DELAY_MS);
      await confirmPublish(user);

      await autoSaving.finishWithLostResponse(lostResponse);
      await advance();
      expect(screen.getByText(SAVE_RESULT_UNKNOWN_MESSAGE)).toBeInTheDocument();
      await advance(AUTO_SAVE_DELAY_MS * 2);
      expect(getWriteRequests()).toHaveLength(1);
      await confirmPublish(user);
      await advance();

      expect(serverPosts.at(-1)).toMatchObject({ content: '새 글의 본문!', status: 'PUBLISHED' });
      expect(getWriteRequests()).toHaveLength(2);
    });
  });

  describe('임시 저장 글의 자동 저장이 500으로 실패했을 때', () => {
    const startAutoSavingB = async (user: User) => {
      await openWriteView(getDraftAddress(DRAFT_B));
      expect(await screen.findByDisplayValue('글B')).toBeInTheDocument();
      await user.type(await findBodyField(), ' 고침');
      const autoSaving = holdNextWrite();
      await advance(AUTO_SAVE_DELAY_MS);

      return autoSaving;
    };

    beforeEach(() => {
      jest.useFakeTimers();
    });

    it.each([
      ['저장된 뒤였으면', true],
      ['되돌려졌으면', false],
    ])('%s, 저절로 다시 보내 글B 하나에 저장된다', async (_, isSaved) => {
      const user = userEvent.setup({ delay: null });
      const autoSaving = await startAutoSavingB(user);
      await (isSaved ? autoSaving.finishWithLostResponse(500) : autoSaving.fail(500));
      await advance(AUTO_SAVE_DELAY_MS);

      expect(serverPosts).toEqual([DRAFT_A, { ...DRAFT_B, content: '글B의 본문 고침' }]);
      expect(getWriteRequests().map(({ method }) => method)).toEqual(['PATCH', 'PATCH']);
      expect(screen.queryByText(UNSAVED_LABEL)).not.toBeInTheDocument();
    });

    it('그 저장을 기다리던 발행은 이어서 나가고, 글B가 발행된 채로 남는다', async () => {
      const user = userEvent.setup({ delay: null });
      const autoSaving = await startAutoSavingB(user);
      await openPublishConfirm(user);
      await confirmPublish(user);
      await autoSaving.finishWithLostResponse(500);
      await advance(AUTO_SAVE_DELAY_MS * 2);

      expect(serverPosts).toEqual([DRAFT_A, { ...PUBLISHED_B, content: '글B의 본문 고침' }]);
      expect(getWriteRequests()).toHaveLength(2);
    });
  });

  describe('고치는 글이 이미 발행된 글일 때', () => {
    beforeEach(() => {
      jest.useFakeTimers();
    });

    it.each([
      ['지금 BE에서', false],
      ['임시 저장으로 바꾸면 409로 거절하는 BE에서', true],
    ])('%s, 발행된 글B를 열어 고쳐도 내려가지 않고, 다시 발행해야 고친 내용이 공개된다', async (_, isRejected) => {
      const user = userEvent.setup({ delay: null });
      isRevertToDraftRejected = isRejected;
      serverPosts = [DRAFT_A, PUBLISHED_B];
      await openWriteView(getDraftAddress(DRAFT_B));
      expect(await screen.findByDisplayValue('글B')).toBeInTheDocument();
      await user.type(await findBodyField(), ' 고침');
      await advance(AUTO_SAVE_DELAY_MS * 2);
      expect(screen.getByText(UNSAVED_LABEL)).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: '임시저장' }));
      await advance();
      expect(screen.getByText(ALREADY_PUBLISHED_MESSAGE)).toBeInTheDocument();
      expect(serverPosts).toEqual([DRAFT_A, PUBLISHED_B]);
      await openPublishConfirm(user);
      await confirmPublish(user);
      await advance();

      expect(serverPosts).toEqual([DRAFT_A, { ...PUBLISHED_B, content: '글B의 본문 고침' }]);
    });

    it('고치는 동안 다른 탭에서 발행돼 자동 저장이 409로 거절되면, 다시 보내지 않고 내용을 남긴다', async () => {
      const user = userEvent.setup({ delay: null });
      isRevertToDraftRejected = true;
      await openWriteView(getDraftAddress(DRAFT_B));
      expect(await screen.findByDisplayValue('글B')).toBeInTheDocument();
      await user.type(await findBodyField(), ' 고침');
      serverPosts = [DRAFT_A, PUBLISHED_B];
      await advance(AUTO_SAVE_DELAY_MS * 3);

      expect(getWriteRequests()).toHaveLength(1);
      expect(screen.getByText(UNSAVED_LABEL)).toBeInTheDocument();
      expect(await findBodyField()).toHaveValue('글B의 본문 고침');
      await user.click(screen.getByRole('button', { name: '임시저장' }));
      await advance();
      expect(screen.getByText(ALREADY_PUBLISHED_MESSAGE)).toBeInTheDocument();
    });

    it('로그인한 계정이 바뀌어 글B를 찾지 못한 것이면, 다시 눌러도 새 글을 만들지 않는다', async () => {
      const user = userEvent.setup({ delay: null });
      await openWriteView(getDraftAddress(DRAFT_B));
      expect(await screen.findByDisplayValue('글B')).toBeInTheDocument();
      await openPublishConfirm(user);
      serverPosts = [DRAFT_A];
      currentUser = { ...ME, id: 'other-id' };
      await confirmPublish(user);
      await advance();
      expect(screen.getByText(PUBLISH_FAILED_MESSAGE)).toBeInTheDocument();
      await confirmPublish(user);
      await advance();

      expect(serverPosts).toEqual([DRAFT_A]);
      expect(getWriteRequests().every(({ method }) => method === 'PATCH')).toBe(true);
    });
  });

  it('발행하기를 잇달아 두 번 눌러도, 한 번만 보내고 실패한 뒤 저절로 다시 보내지 않는다', async () => {
    const user = userEvent.setup();
    await openWriteView('/write');
    await writeNewPost(user);
    await openPublishConfirm(user);
    const publishing = holdNextWrite();
    // 첫 번째로 누른 것이 화면에 그려져 버튼이 막히기 전에 한 번 더 누른다.
    const publishButton = screen.getAllByRole('button', { name: '발행하기' }).at(-1)!;
    act(() => {
      publishButton.click();
      publishButton.click();
    });
    await publishing.fail();

    expect(await screen.findByText(PUBLISH_FAILED_MESSAGE)).toBeInTheDocument();
    expect(getWriteRequests()).toHaveLength(1);
  });

  it.each([
    ['글B', getDraftAddress(DRAFT_B)],
    ['새 글', '/write'],
  ])('%s의 발행이 끝난 직후 뒤로 가 주소가 글A로 바뀌면, 글A가 보이고 고칠 수 있다', async (_, address) => {
    jest.useFakeTimers();
    const user = userEvent.setup({ delay: null });
    await openWriteView(getDraftAddress(DRAFT_A));
    expect(await screen.findByDisplayValue('글A')).toBeInTheDocument();
    await changeAddress(address);
    if (address === '/write') await writeNewPost(user);
    else expect(await screen.findByDisplayValue('글B')).toBeInTheDocument();
    await typeBehindConfirm(user, '!');
    await openPublishConfirm(user);
    await confirmPublish(user);
    await act(() => jest.advanceTimersByTimeAsync(1000));
    expect(window.location.pathname).toMatch(/^\/posts\//);
    const publishedPost = serverPosts.at(-1)!;
    expect(publishedPost).toMatchObject({ content: expect.stringMatching(/!$/), status: 'PUBLISHED' });

    // 글 화면이 열리기 전에 뒤로 가면, 편집기가 닫히지 않은 채 주소만 바뀐다.
    await changeAddress(getDraftAddress(DRAFT_A));
    await act(() => jest.advanceTimersByTimeAsync(AUTO_SAVE_DELAY_MS));
    expect(await findBodyField()).toHaveValue('글A의 본문');
    expect(hasUnsavedWarning()).toBe(false);
    expect(getWriteRequests()).toHaveLength(1);
    await typeBehindConfirm(user, ' 고침');
    await act(() => jest.advanceTimersByTimeAsync(AUTO_SAVE_DELAY_MS));

    expect(serverPosts.find(({ id }) => id === DRAFT_A.id)).toEqual({ ...DRAFT_A, content: '글A의 본문 고침' });
    expect(serverPosts).toContainEqual(publishedPost);
    expect(serverPosts).toHaveLength(address === '/write' ? 3 : 2);
  });

  it('지워진 글인지 확인하는 조회가 늦게 끝나도, 그사이 새로 만든 글을 다시 발행하면 그 글 하나가 발행된다', async () => {
    const user = userEvent.setup();
    await openWriteView(getDraftAddress(DRAFT_B));
    expect(await screen.findByDisplayValue('글B')).toBeInTheDocument();
    await user.type(await findBodyField(), ' 고침');
    await openPublishConfirm(user);
    serverPosts = [DRAFT_A];
    const checkingDeletion = holdNextDraftRead();
    await confirmPublish(user);
    expect(await screen.findByText(PUBLISH_FAILED_MESSAGE)).toBeInTheDocument();
    // 확인하는 조회를 보내지 않는 구현이면, 아래에서 편집기가 다시 읽는 조회를 붙잡지 않는다.
    nextDraftReadGate = undefined;
    await user.click(screen.getByRole('button', { name: '취소' }));

    // 다른 탭에서 돌아오면 브라우저가 이 이벤트를 보내고, 편집기는 글이 지워진 것을 알아 새 글로 바뀐다.
    window.dispatchEvent(new Event('visibilitychange'));
    await waitFor(() => expect(window.location.search).toBe(''));
    await notifyReplacedAddress();
    await user.click(screen.getByRole('button', { name: '임시저장' }));
    await waitFor(() => expect(window.location.search).toContain('draftId='));
    await notifyReplacedAddress();
    const newPost = { title: '글B', content: '글B의 본문 고침' };
    expect(serverPosts).toEqual([DRAFT_A, expect.objectContaining({ ...newPost, status: 'DRAFT' })]);
    await checkingDeletion.finish();
    await waitForRequests();

    await openPublishConfirm(user);
    await confirmPublish(user);
    await waitForPublishedAddress();

    expect(serverPosts).toEqual([DRAFT_A, expect.objectContaining({ ...newPost, status: 'PUBLISHED' })]);
  });

  describe('본문에 넣을 이미지를 올리는 중일 때', () => {
    it.each([
      ['선택했던 곳의 앞을', { initialSelectionStart: 0, initialSelectionEnd: 0 }, '다시 쓴 새 글의 본문'],
      ['선택했던 곳을', { initialSelectionStart: 5, initialSelectionEnd: 7 }, '새 글의 다시 쓴 '],
    ])('%s 고치면, 글자를 지우지 않고 이미지만 들어간다', async (_, editedRange, editedContent) => {
      const user = userEvent.setup();
      await openWriteView('/write');
      await writeNewPost(user);
      const bodyField = (await findBodyField()) as HTMLTextAreaElement;
      bodyField.setSelectionRange(5, 7);
      const uploading = holdUpload();
      await selectImage();
      await user.type(bodyField, '다시 쓴 ', editedRange);
      expect(bodyField).toHaveValue(editedContent);

      await uploading.finish();
      expect(await screen.findByDisplayValue(new RegExp(IMAGE_ID))).toBeInTheDocument();

      expect(bodyField.value).toContain(IMAGE_MARKDOWN);
      expect(bodyField.value.replace(IMAGE_MARKDOWN, '').replace(/\n/g, '')).toBe(editedContent);
    });

    it('본문을 고치지 않으면, 선택했던 글자가 있던 곳에 글자 대신 이미지가 들어간다', async () => {
      const user = userEvent.setup();
      await openWriteView('/write');
      await writeNewPost(user);
      const bodyField = (await findBodyField()) as HTMLTextAreaElement;
      bodyField.setSelectionRange(2, 4);
      const uploading = holdUpload();
      await selectImage();
      expect(bodyField).toHaveValue('새 글의 본문');

      await uploading.finish();
      expect(await screen.findByDisplayValue(new RegExp(IMAGE_ID))).toBeInTheDocument();

      expect(bodyField.value.replace(/\n/g, '')).toBe(`새 ${IMAGE_MARKDOWN} 본문`);
    });

    it('창을 연 뒤 올리기가 끝나면, 그사이 고친 제목과 본문에 이미지가 더해져 발행된다', async () => {
      const user = userEvent.setup();
      await openWriteView('/write');
      await writeNewPost(user);
      const uploading = holdUpload();
      await selectImage();
      await user.type(await findBodyField(), '!');
      await user.type(screen.getByPlaceholderText('제목을 입력해주세요'), '!');
      await openPublishConfirm(user);
      await uploading.finish();
      expect(await screen.findByDisplayValue(new RegExp(IMAGE_ID))).toBeInTheDocument();

      await confirmPublish(user);
      await waitForPublishedAddress();

      const [, , publishedPost] = serverPosts;
      expect(publishedPost).toMatchObject({ title: '새 글!', status: 'PUBLISHED' });
      expect(publishedPost.content).toContain(IMAGE_MARKDOWN);
      expect(publishedPost.content.replace(IMAGE_MARKDOWN, '').replace(/\n/g, '')).toBe('새 글의 본문!');
    });

    const getLastWrittenPost = (): CreatePostRequest => {
      const lastWrite = jest
        .mocked(global.fetch)
        .mock.calls.findLast(([url]) => /\/api\/posts(\/|$)/.test(String(url)));
      return JSON.parse(String(lastWrite?.[1]?.body));
    };

    it.each([
      ['창을 열기 전에 고른 본문 이미지를', '이미지', false],
      ['창을 연 뒤에 고른 본문 이미지를', '이미지', true],
      ['대표 이미지를', '대표 이미지 선택', false],
    ])(
      '%s 다 올리기 전에 발행하면 발행되지 않고 안내가 뜨며, 다 올린 뒤 누르면 이미지까지 발행된다',
      async (_, label, isSelectedBehindConfirm) => {
        const user = userEvent.setup();
        await openWriteView('/write');
        await writeNewPost(user);
        const uploading = holdUpload();
        if (!isSelectedBehindConfirm) await selectImage(label);
        await openPublishConfirm(user);
        if (isSelectedBehindConfirm) await selectImage(label);

        await confirmPublish(user);
        expect(await screen.findByText(IMAGE_UPLOADING_MESSAGE)).toBeInTheDocument();
        await waitForRequests();
        expect(serverPosts).toEqual([DRAFT_A, DRAFT_B]);
        await uploading.finish();
        await waitForRequests();
        expect(serverPosts).toEqual([DRAFT_A, DRAFT_B]);
        await confirmPublish(user);
        await waitForPublishedAddress();

        const publishedNewPost = expect.objectContaining({ title: '새 글', status: 'PUBLISHED' });
        expect(serverPosts).toEqual([DRAFT_A, DRAFT_B, publishedNewPost]);
        const { content, thumbnailAttachmentId } = getLastWrittenPost();
        expect(content?.replace(IMAGE_MARKDOWN, '').replace(/\n/g, '')).toBe('새 글의 본문');
        expect(label === '이미지' ? content : thumbnailAttachmentId).toContain(IMAGE_ID);
      },
    );

    it('창을 연 채 떠난 뒤에도 다 올리기 전에는 발행되지 않고, 다 올린 뒤 누르면 이미지까지 발행된다', async () => {
      const user = userEvent.setup();
      const { moveToDraftList } = await openWriteView('/write');
      await writeNewPost(user);
      const uploading = holdUpload();
      await selectImage();
      await openPublishConfirm(user);
      await moveToDraftList();

      await confirmPublish(user);
      expect(await screen.findByText(IMAGE_UPLOADING_MESSAGE)).toBeInTheDocument();
      expect(serverPosts).toEqual([DRAFT_A, DRAFT_B]);
      await uploading.finish();
      await waitForRequests();
      await confirmPublish(user);
      await waitForPublishedAddress();

      const [, , publishedPost] = serverPosts;
      expect(serverPosts).toHaveLength(3);
      expect(publishedPost).toMatchObject({ title: '새 글', status: 'PUBLISHED' });
      expect(publishedPost.content.replace(/\n/g, '')).toBe(`새 글의 본문${IMAGE_MARKDOWN}`);
    });

    it.each([
      ['편집기에 있을 때', false],
      ['창을 연 채 떠난 뒤에', true],
    ])('%s 올리기가 실패하면, 알림이 뜨고 이미지 없이 발행할 수 있다', async (_, isEditorLeft) => {
      const user = userEvent.setup();
      const { moveToDraftList } = await openWriteView('/write');
      await writeNewPost(user);
      const uploading = holdUpload();
      await selectImage();
      await openPublishConfirm(user);
      if (isEditorLeft) await moveToDraftList();

      await uploading.fail();
      expect(await screen.findByText(UPLOAD_FAILED_MESSAGE)).toBeInTheDocument();
      await confirmPublish(user);
      await waitForPublishedAddress();

      expect(serverPosts).toEqual([DRAFT_A, DRAFT_B, expect.objectContaining(NEW_POST)]);
    });

    it('글B의 창을 연 채 주소가 글A로 바뀌면, 올린 이미지는 글A가 아니라 글B에 들어가 발행된다', async () => {
      const user = userEvent.setup();
      await openWriteView(getDraftAddress(DRAFT_B));
      expect(await screen.findByDisplayValue('글B')).toBeInTheDocument();
      const uploading = holdUpload();
      await selectImage();
      await openPublishConfirm(user);

      await changeAddress(getDraftAddress(DRAFT_A));
      expect(await screen.findByDisplayValue('글A')).toBeInTheDocument();
      await uploading.finish();
      await waitForRequests();
      expect(await findBodyField()).toHaveValue('글A의 본문');
      await confirmPublish(user);
      await waitForPublishedAddress();

      const [draftA, publishedB] = serverPosts;
      expect(serverPosts).toHaveLength(2);
      expect(draftA).toEqual(DRAFT_A);
      expect(publishedB).toMatchObject({ id: DRAFT_B.id, title: '글B', status: 'PUBLISHED' });
      expect(publishedB.content.replace(IMAGE_MARKDOWN, '').replace(/\n/g, '')).toBe('글B의 본문');
      expect(publishedB.content).toContain(IMAGE_MARKDOWN);
    });
  });

  describe('떠난 글을 다시 열었을 때', () => {
    const editedB = { ...DRAFT_B, content: '글B의 본문 고침' };

    const openDraftB = async () => {
      const page = await openWriteView(getDraftAddress(DRAFT_B), { staleTime: APP_STALE_TIME_MS });
      expect(await screen.findByDisplayValue('글B')).toBeInTheDocument();
      return page;
    };

    const reopen = async ({ moveToDraftList, moveToWriteView }: WritePage, address: string) => {
      await moveToDraftList();
      await moveToWriteView(address);
      await advance();
    };

    beforeEach(() => {
      jest.useFakeTimers();
    });

    it('글B의 앞 창이 닫히고 떠나기 직전의 내용이 보이며, 다시 발행을 눌러야 지금 내용으로 발행된다', async () => {
      const user = userEvent.setup({ delay: null });
      const page = await openDraftB();
      await openPublishConfirm(user);
      await typeBehindConfirm(user, ' 고침');

      await reopen(page, getDraftAddress(DRAFT_B));
      expect(queryConfirm()).not.toBeInTheDocument();
      expect(await findBodyField()).toHaveValue('글B의 본문 고침');
      expect(hasUnsavedWarning()).toBe(true);
      await user.type(await findBodyField(), '!');
      await advance(AUTO_SAVE_DELAY_MS);
      expect(serverPosts).toEqual([DRAFT_A, { ...DRAFT_B, content: '글B의 본문 고침!' }]);
      await openPublishConfirm(user);
      await advance();
      expect(queryConfirm()).toBeInTheDocument();
      await confirmPublish(user);
      await advance();

      expect(serverPosts).toEqual([DRAFT_A, { ...PUBLISHED_B, content: '글B의 본문 고침!' }]);
    });

    it.each([
      ['목록을 거쳐', true],
      ['주소만 바뀌어', false],
    ])('%s 글A를 열 때는 글B의 창이 남고, 이어서 글B를 열면 닫힌다', async (_, isThroughDraftList) => {
      const user = userEvent.setup({ delay: null });
      const page = await openDraftB();
      await openPublishConfirm(user);
      const open = (address: string) => (isThroughDraftList ? reopen(page, address) : changeAddress(address));

      await open(getDraftAddress(DRAFT_A));
      expect(await screen.findByDisplayValue('글A')).toBeInTheDocument();
      expect(queryConfirm()).toBeInTheDocument();
      await open(getDraftAddress(DRAFT_B));
      expect(await screen.findByDisplayValue('글B')).toBeInTheDocument();
      await advance();

      expect(queryConfirm()).not.toBeInTheDocument();
      expect(serverPosts).toEqual([DRAFT_A, DRAFT_B]);
    });

    it('새 글의 창을 연 채 글쓰기를 새로 열면, 창은 남고 새로 쓴 내용은 섞이지 않는다', async () => {
      const user = userEvent.setup({ delay: null });
      const page = await openWriteView('/write');
      await writeNewPost(user);
      await openPublishConfirm(user);

      await reopen(page, '/write');
      expect(queryConfirm()).toBeInTheDocument();
      expect(await findBodyField()).toHaveValue('');
      await typeBehindConfirm(user, '다른 새 글');
      await confirmPublish(user);
      await advance();

      expect(serverPosts).toEqual([DRAFT_A, DRAFT_B, expect.objectContaining(NEW_POST)]);
    });

    it('새 글의 첫 저장의 응답이 오기 전에 목록에서 그 글을 열면, 같은 글인 것을 알게 될 때 앞 창이 닫힌다', async () => {
      const user = userEvent.setup({ delay: null });
      const page = await openWriteView('/write');
      await writeNewPost(user);
      await openPublishConfirm(user);
      await typeBehindConfirm(user, '!');
      const savingResponse = holdNextWriteResponse();
      await advance(AUTO_SAVE_DELAY_MS);
      await reopen(page, getDraftAddress(serverPosts[2]));
      expect(await findBodyField()).toHaveValue('새 글의 본문!');

      await savingResponse.finish();
      await advance();

      expect(queryConfirm()).not.toBeInTheDocument();
      expect(await findBodyField()).toHaveValue('새 글의 본문!');
      expect(serverPosts).toHaveLength(3);
    });

    describe.each(['자동 저장', '임시저장'])('앞 편집기에서 시작한 %s이 늦게 끝나도', (save) => {
      const newestB = {
        id: DRAFT_B.id,
        title: '글B!',
        content: '글B의 본문 고침!',
        categoryPath: 'database/index',
        tags: ['kotlin'],
        thumbnailAttachmentId: IMAGE_ID,
      };

      const reopenAndEdit = async (user: User) => {
        const page = await openDraftB();
        await user.type(await findBodyField(), ' 고침');
        const saving = holdNextWrite();
        if (save === '임시저장') await user.click(screen.getByRole('button', { name: '임시저장' }));
        else await advance(AUTO_SAVE_DELAY_MS);
        await reopen(page, getDraftAddress(DRAFT_B));
        expect(await findBodyField()).toHaveValue('글B의 본문 고침');
        await user.type(screen.getByPlaceholderText('제목을 입력해주세요'), '!');
        await user.type(await findBodyField(), '!');
        await user.type(screen.getByRole('textbox', { name: /^카테고리/ }), '/index');
        await user.type(screen.getByRole('textbox', { name: '태그' }), 'kotlin{Enter}');
        await selectImage('대표 이미지 선택');
        await advance();

        return saving;
      };

      it.each([
        ['바로 성공해도', 0, false],
        ['바로 거절돼도', 0, true],
        ['새 편집기가 자동 저장할 때를 지나 성공해도', AUTO_SAVE_DELAY_MS, false],
      ])('%s, 새 편집기의 내용과 설정이 그대로 보이고 마지막에 저장된다', async (_, delayMs, isFailed) => {
        const user = userEvent.setup({ delay: null });
        const saving = await reopenAndEdit(user);

        await advance(delayMs);
        await (isFailed ? saving.fail() : saving.finish());
        await advance(AUTO_SAVE_DELAY_MS);

        expect(serverPosts).toEqual([DRAFT_A, { ...newestB, status: 'DRAFT' }]);
        expect(screen.getByPlaceholderText('제목을 입력해주세요')).toHaveValue('글B!');
        expect(await findBodyField()).toHaveValue('글B의 본문 고침!');
        expect(screen.getByRole('textbox', { name: /^카테고리/ })).toHaveValue('database/index');
        expect(screen.getByRole('button', { name: 'kotlin 태그 삭제' })).toBeInTheDocument();
      });

      it('새 창에서 고른 비공개가 그대로이고, 저장이 끝난 뒤에야 새 내용이 비공개로 발행된 채로 남는다', async () => {
        const user = userEvent.setup({ delay: null });
        const saving = await reopenAndEdit(user);
        await openPublishConfirm(user);
        await user.click(screen.getByRole('button', { name: /^비공개/ }));
        await confirmPublish(user);
        await advance();
        expect(getWriteRequests().filter(({ method }) => method === 'PATCH')).toHaveLength(1);

        await saving.finish();
        await advance(AUTO_SAVE_DELAY_MS);

        expect(serverPosts).toEqual([DRAFT_A, { ...newestB, status: 'PRIVATE' }]);
      });
    });

    it('앞 편집기에서 올리던 이미지는, 새로 친 글자를 지우지 않고 보이는 본문에 들어간다', async () => {
      const user = userEvent.setup({ delay: null });
      const page = await openDraftB();
      const uploading = holdUpload();
      await selectImage();
      await openPublishConfirm(user);
      await reopen(page, getDraftAddress(DRAFT_B));
      await user.type(await findBodyField(), '!');

      await uploading.finish();
      await advance(AUTO_SAVE_DELAY_MS);

      const { value } = (await findBodyField()) as HTMLTextAreaElement;
      expect(value).toContain(IMAGE_MARKDOWN);
      expect(value.replace(IMAGE_MARKDOWN, '').replace(/\n/g, '')).toBe('글B의 본문!');
      expect(serverPosts).toEqual([DRAFT_A, { ...DRAFT_B, content: value }]);
    });

    describe('발행 요청이 나가 있었으면', () => {
      const publishAndReopen = async (user: User) => {
        const page = await openDraftB();
        await user.type(await findBodyField(), ' 고침');
        await openPublishConfirm(user);
        const publishing = holdNextWrite();
        await confirmPublish(user);
        await reopen(page, getDraftAddress(DRAFT_B));
        await typeBehindConfirm(user, '?');

        return publishing;
      };

      it('성공할 때까지 편집기가 막혀 있고, 확인한 내용이 발행된 채로 남는다', async () => {
        const user = userEvent.setup({ delay: null });
        const publishing = await publishAndReopen(user);

        await publishing.finish();
        await advance();
        expect(window.location.pathname).toBe('/posts/draft-b');
        expect(queryConfirm()).not.toBeInTheDocument();
        // 다음 화면을 불러오는 동안에는 편집기가 아직 보인다.
        await typeBehindConfirm(user, '?');
        await advance(AUTO_SAVE_DELAY_MS);

        expect(serverPosts).toEqual([DRAFT_A, { ...editedB, status: 'PUBLISHED' }]);
        expect(getWriteRequests()).toHaveLength(1);
      });

      it('거절되면, 알린 뒤 창이 닫히고 발행하려던 내용이 남아 임시 저장된다', async () => {
        const user = userEvent.setup({ delay: null });
        const publishing = await publishAndReopen(user);

        await publishing.fail();
        await advance();
        expect(screen.getByText(PUBLISH_FAILED_MESSAGE)).toBeInTheDocument();
        expect(queryConfirm()).not.toBeInTheDocument();
        expect(await findBodyField()).toHaveValue('글B의 본문 고침');
        await advance(AUTO_SAVE_DELAY_MS);

        expect(serverPosts).toEqual([DRAFT_A, editedB]);
      });

      it('발행됐는지 모르면, 알린 뒤 창이 닫히고 내용이 남으며 임시 저장으로 내리지 않는다', async () => {
        const user = userEvent.setup({ delay: null });
        const publishing = await publishAndReopen(user);

        isDraftReadFailing = true;
        await publishing.finishWithLostResponse();
        await advance();
        expect(screen.getByText(PUBLISH_RESULT_UNKNOWN_UNSAVED_MESSAGE)).toBeInTheDocument();
        expect(queryConfirm()).not.toBeInTheDocument();
        await user.type(await findBodyField(), '!');
        await advance(AUTO_SAVE_DELAY_MS * 2);

        expect(await findBodyField()).toHaveValue('글B의 본문 고침!');
        expect(serverPosts).toEqual([DRAFT_A, { ...editedB, status: 'PUBLISHED' }]);
        expect(getWriteRequests()).toHaveLength(1);
      });
    });
  });

  describe('평소처럼 쓰고 발행할 때', () => {
    it('새 글을 쓰고 발행하면 새 글 하나가 발행되고 그 글 화면으로 간다', async () => {
      const user = userEvent.setup();
      await openWriteView('/write');
      await writeNewPost(user);

      await openPublishConfirm(user);
      await confirmPublish(user);
      await waitForPublishedAddress();

      expect(serverPosts).toEqual([DRAFT_A, DRAFT_B, expect.objectContaining(NEW_POST)]);
      expect(window.location.pathname).toBe(`/posts/${serverPosts.at(-1)!.id}`);
      expect(getWriteRequests()).toEqual([{ method: 'POST', path: '/api/posts' }]);
    });

    it('새 글을 임시 저장한 뒤 발행하면 그 글 하나가 발행된다', async () => {
      const user = userEvent.setup();
      await openWriteView('/write');
      await writeNewPost(user);
      await user.click(screen.getByRole('button', { name: '임시저장' }));
      await waitFor(() => expect(window.location.search).toContain('draftId='));
      await notifyReplacedAddress();

      await openPublishConfirm(user);
      await confirmPublish(user);
      await waitForPublishedAddress();

      expect(serverPosts).toEqual([DRAFT_A, DRAFT_B, expect.objectContaining(NEW_POST)]);
    });

    it('임시 저장 글을 고쳐 발행하면 고친 내용으로 그 글이 발행되고 그 글 화면으로 간다', async () => {
      const user = userEvent.setup();
      await openWriteView(getDraftAddress(DRAFT_B));
      expect(await screen.findByDisplayValue('글B')).toBeInTheDocument();
      await user.type(await findBodyField(), ' 고침');

      await openPublishConfirm(user);
      await confirmPublish(user);
      await waitForPublishedAddress();

      expect(serverPosts).toEqual([DRAFT_A, { ...PUBLISHED_B, content: '글B의 본문 고침' }]);
      expect(window.location.pathname).toBe(`/posts/${DRAFT_B.id}`);
      expect(getWriteRequests()).toMatchObject([{ path: `/api/posts/${DRAFT_B.id}` }]);
    });

    it('없어진 임시 저장 글의 주소로 들어와 쓰고 발행하면 새 글로 발행된다', async () => {
      const user = userEvent.setup();
      const { moveToWriteView } = await openWriteView('/write?draftId=deleted-draft');
      await waitFor(() => expect(window.location.search).toBe(''));
      await moveToWriteView('/write');
      await writeNewPost(user);

      await openPublishConfirm(user);
      await confirmPublish(user);
      await waitForPublishedAddress();

      expect(serverPosts).toEqual([DRAFT_A, DRAFT_B, expect.objectContaining(NEW_POST)]);
    });

    it('발행한 글을 고치면 발행된 채로 내용만 바뀐다', async () => {
      const user = userEvent.setup();
      serverPosts = [DRAFT_A, PUBLISHED_B];
      await openWriteView(`/write?postId=${PUBLISHED_B.id}`);
      expect(await screen.findByDisplayValue('글B')).toBeInTheDocument();
      await user.type(await findBodyField(), ' 고침');

      await user.click(screen.getByRole('button', { name: '수정하기' }));
      await waitForPublishedAddress();

      expect(serverPosts).toEqual([DRAFT_A, { ...PUBLISHED_B, content: '글B의 본문 고침' }]);
    });
  });
});
