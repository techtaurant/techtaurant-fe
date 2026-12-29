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
  Required<Pick<CreatePostRequest, 'categoryPath' | 'tags'>>;

const ME = { id: 'my-id', name: '김디비', email: 'me@example.com', profileImageUrl: '' };
const AUTO_SAVE_DELAY_MS = 30_000;
const PUBLISH_WAIT_LIMIT_MS = 15_000;
const PUBLISH_FAILED_MESSAGE = '발행하지 못했어요. 잠시 후 다시 시도해주세요.';
const PUBLISH_RESULT_UNKNOWN_MESSAGE = '발행됐는지 확인하지 못했어요. 새 탭에서 내 글을 확인한 뒤 다시 시도해주세요.';
const PUBLISH_RESULT_UNKNOWN_UNSAVED_MESSAGE = `${PUBLISH_RESULT_UNKNOWN_MESSAGE} 고친 내용은 아직 저장되지 않았어요.`;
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
  if (path === '/api/users/me') return ME;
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
  const { categoryPath, content, status, tags, title } = {
    ...serverPosts.find((post) => post.id === id),
    ...request,
  } as ServerPost;
  if (status !== 'DRAFT' && (!title.trim() || !content.trim())) return undefined;

  serverPosts = [...serverPosts.filter((post) => post.id !== id), { id, categoryPath, content, status, tags, title }];

  return { id };
};

const buildResponse = (status: number, data?: unknown) =>
  ({
    ok: status === 200,
    status,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ data }),
  }) as unknown as Response;

const respond = async (url: Parameters<typeof fetch>[0], init?: RequestInit) => {
  const { pathname: path } = new URL(String(url), 'https://api.example.com');
  const method = init?.method ?? 'GET';
  if (method === 'GET') {
    if (path.startsWith('/api/posts/drafts/')) {
      const gate = nextDraftReadGate;
      nextDraftReadGate = undefined;
      await gate;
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

  const writtenPost = writeServerPost(method, path, JSON.parse(String(init?.body)));
  if (lostResponse === 'disconnected') throw new TypeError('Failed to fetch');
  if (lostResponse) return buildResponse(lostResponse);

  return buildResponse(writtenPost ? 200 : 400, writtenPost);
};

const holdNextWrite = () => {
  const { promise, reject, resolve } = Promise.withResolvers<LostResponse | void>();
  nextWriteGate = promise;

  return {
    fail: (status = 500) => act(async () => reject(new Error('요청 실패', { cause: status }))),
    failBeforeServer: () => act(async () => reject(new TypeError('Failed to fetch'))),
    finish: () => act(async () => resolve()),
    finishWithLostResponse: (lostResponse: LostResponse = 'disconnected') => act(async () => resolve(lostResponse)),
  };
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

const openWriteView = async (address: string) => {
  await changeAddress(address);

  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 0 } } });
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
      '$name의 저장이 누른 때부터 15초 안에 끝나지 않으면, 끊고 발행한 글 하나가 그대로 남는다',
      async ({ address, publishedPosts }) => {
        const user = userEvent.setup({ delay: null });
        await openConfirmWhileAutoSaving(user, address);

        await confirmPublish(user);
        const publishing = holdNextWrite();
        await act(() => jest.advanceTimersByTimeAsync(PUBLISH_WAIT_LIMIT_MS + 1000));
        expect(screen.queryByText('자동 저장에 실패했어요.')).not.toBeInTheDocument();
        await act(() => jest.advanceTimersByTimeAsync(AUTO_SAVE_DELAY_MS));
        await publishing.finish();
        await act(() => jest.advanceTimersByTimeAsync(AUTO_SAVE_DELAY_MS));

        expect(serverPosts).toEqual(publishedPosts);
        expect(window.location.pathname).toBe(`/posts/${serverPosts.at(-1)!.id}`);
      },
    );

    it.each(slowSaveCases)(
      '$name의 저장을 끊고 보낸 발행이 실패하면, 다시 임시 저장되고 또 눌러도 글 하나만 발행된다',
      async ({ address, publishedPosts }) => {
        const user = userEvent.setup({ delay: null });
        await openConfirmWhileAutoSaving(user, address);
        await confirmPublish(user);
        const publishing = holdNextWrite();
        await act(() => jest.advanceTimersByTimeAsync(PUBLISH_WAIT_LIMIT_MS));
        await publishing.fail();
        // sonner는 토스트를 다음 타이머에서 그린다.
        await act(() => jest.advanceTimersByTimeAsync(0));
        const hasFailureNotice = !!screen.queryByText(PUBLISH_FAILED_MESSAGE);

        await act(() => jest.advanceTimersByTimeAsync(AUTO_SAVE_DELAY_MS));
        expect(serverPosts.at(-1)).toMatchObject({ content: expect.stringMatching(/!$/), status: 'DRAFT' });
        expect(hasFailureNotice).toBe(true);
        await confirmPublish(user);
        await act(() => jest.advanceTimersByTimeAsync(1000));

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
    const advance = (delayMs: number) => act(() => jest.advanceTimersByTimeAsync(delayMs));

    const publishEditedB = async (user: User) => {
      await openWriteView(getDraftAddress(DRAFT_B));
      expect(await screen.findByDisplayValue('글B')).toBeInTheDocument();
      await user.type(await findBodyField(), ' 고침');
      await openPublishConfirm(user);
      const publishing = holdNextWrite();
      await confirmPublish(user);

      return publishing;
    };

    beforeEach(() => {
      jest.useFakeTimers();
    });

    it.each<[string, LostResponse]>([
      ['응답이 오다 끊기면', 'disconnected'],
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
      await confirmPublish(user);
      await advance(1000);

      expect(window.location.pathname).toBe('/posts/draft-b');
      expect(serverPosts).toEqual([DRAFT_A, editedPublishedB]);
    });

    it('창을 연 뒤에 고친 내용이 있어도, 발행된 글B를 임시 저장으로 내리지 않는다', async () => {
      const user = userEvent.setup({ delay: null });
      await openWriteView(getDraftAddress(DRAFT_B));
      expect(await screen.findByDisplayValue('글B')).toBeInTheDocument();
      await openPublishConfirm(user);
      await typeBehindConfirm(user, ' 고침');
      const publishing = holdNextWrite();
      await confirmPublish(user);
      await publishing.finishWithLostResponse();
      await advance(AUTO_SAVE_DELAY_MS * 2);

      expect(serverPosts).toEqual([DRAFT_A, editedPublishedB]);
      expect(await findBodyField()).toHaveValue('글B의 본문 고침');
    });

    it('새 글의 요청이 서버에 닿지 못했으면, 임시 저장 글을 만들지 않고, 다시 누르면 새 글 하나가 발행된다', async () => {
      const user = userEvent.setup({ delay: null });
      await openWriteView('/write');
      await writeNewPost(user);
      await openPublishConfirm(user);
      const publishing = holdNextWrite();
      await confirmPublish(user);
      await publishing.failBeforeServer();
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

    it('새 글이 발행됐는데 응답만 끊겼으면, 같은 내용의 임시 저장 글이 더 생기지 않는다', async () => {
      const user = userEvent.setup({ delay: null });
      await openWriteView('/write');
      await writeNewPost(user);
      await openPublishConfirm(user);
      const publishing = holdNextWrite();
      await confirmPublish(user);
      await publishing.finishWithLostResponse();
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

    it('앞선 자동 저장을 끊고 보낸 발행이면, 끊은 저장을 다시 보내지 않고 저장하지 않은 내용으로 남긴다', async () => {
      const user = userEvent.setup({ delay: null });
      await openWriteView(getDraftAddress(DRAFT_B));
      expect(await screen.findByDisplayValue('글B')).toBeInTheDocument();
      await openPublishConfirm(user);
      await typeBehindConfirm(user, ' 고침');
      holdNextWrite();
      await advance(AUTO_SAVE_DELAY_MS);
      await confirmPublish(user);
      const publishing = holdNextWrite();
      await advance(PUBLISH_WAIT_LIMIT_MS);
      await publishing.finishWithLostResponse();
      await advance(AUTO_SAVE_DELAY_MS * 2);

      expect(serverPosts).toEqual([DRAFT_A, editedPublishedB]);
      expect(getWriteRequests()).toHaveLength(2);
      expect(hasUnsavedWarning()).toBe(true);
    });

    it.each([
      ['고치지 않았으면', false],
      ['고친 내용이 이미 자동 저장됐으면', true],
    ])('%s, 저장되지 않았다고 말하지 않는다', async (_, isAutoSaved) => {
      const user = userEvent.setup({ delay: null });
      await openWriteView(getDraftAddress(DRAFT_B));
      expect(await screen.findByDisplayValue('글B')).toBeInTheDocument();
      if (isAutoSaved) await user.type(await findBodyField(), ' 고침');
      await advance(AUTO_SAVE_DELAY_MS);
      await openPublishConfirm(user);
      const publishing = holdNextWrite();
      await confirmPublish(user);
      await publishing.finishWithLostResponse();
      await advance(0);

      expect(screen.getByText(PUBLISH_RESULT_UNKNOWN_MESSAGE)).toBeInTheDocument();
    });

    it('창을 닫고 이어서 고치면, 고친 내용이 임시 저장된다', async () => {
      const user = userEvent.setup({ delay: null });
      const publishing = await publishEditedB(user);
      await publishing.failBeforeServer();
      await advance(1000);
      await user.click(screen.getByRole('button', { name: '취소' }));
      await user.type(await findBodyField(), '!');
      await advance(AUTO_SAVE_DELAY_MS);

      expect(serverPosts).toEqual([DRAFT_A, { ...DRAFT_B, content: '글B의 본문 고침!' }]);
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
