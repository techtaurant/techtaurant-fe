import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type * as React from 'react';

import type { PostDetailResponse } from '@/shared/api/generated';
import { PostWriteView } from '@/views/post-write/ui/post-write-view';

const ME = { id: 'my-id', name: '김디비', email: 'me@example.com', profileImageUrl: '' };
const POST_ID = 'post-id';
const DRAFT_ADDRESS = `/write?draftId=${POST_ID}`;
const AUTO_SAVE_DELAY_MS = 30_000;

const mockAddress = {
  listeners: new Set<() => void>(),
  searchParams: new URLSearchParams(),
};
const mockRouter = {
  back: jest.fn(),
  push: jest.fn(),
  replace: (address: string) => window.history.replaceState(null, '', address),
};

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
const readPost = jest.fn<Promise<PostDetailResponse | null>, []>();
const createDraft = jest.fn<Promise<{ id: string }>, []>();

const createPost = (overrides: Partial<PostDetailResponse> = {}): PostDetailResponse => ({
  id: POST_ID,
  title: '저장한 제목',
  content: '저장한 본문',
  author: ME,
  coauthors: [],
  tags: [],
  viewCount: 0,
  likeCount: 0,
  commentCount: 0,
  likeStatus: 'NONE',
  status: 'DRAFT',
  isRead: false,
  canEdit: true,
  canDelete: true,
  attachmentPresignedUrls: [],
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
  ...overrides,
});

const readResponseData = async (method: string, path: string) => {
  switch (`${method} ${path}`) {
    case 'GET /api/users/me':
      return ME;
    case 'GET /api/posts/drafts':
      return { content: [], nextCursor: null };
    case `GET /api/posts/drafts/${POST_ID}`:
      return readPost();
    case 'POST /api/posts':
      return createDraft();
    default:
      throw new Error(`예상하지 못한 요청입니다: ${method} ${path}`);
  }
};

// 데이터가 null이면 없는 글로 보고 404로 답한다.
const respond = async (url: Parameters<typeof fetch>[0], init?: RequestInit) => {
  const { pathname } = new URL(String(url), 'https://api.example.com');
  const data = await readResponseData(init?.method ?? 'GET', pathname);

  return {
    ok: data !== null,
    status: data === null ? 404 : 200,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ data }),
  } as unknown as Response;
};

const getAddress = () => `${window.location.pathname}${window.location.search}`;

// Next.js는 history로 바꾼 주소도 useSearchParams에 알린다. 대역에서는 주소를 바꾼 뒤 직접 알린다.
const announceAddress = () =>
  act(async () => {
    mockAddress.searchParams = new URLSearchParams(window.location.search);
    mockAddress.listeners.forEach((listener) => listener());
  });

const changeAddress = async (address: string) => {
  window.history.pushState(null, '', address);
  await announceAddress();
};

const openWriteView = async (address: string) => {
  await changeAddress(address);

  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: 0 } } })}>
      <PostWriteView />
    </QueryClientProvider>,
  );
};

const findTitleField = () => screen.findByPlaceholderText<HTMLInputElement>('제목을 입력해주세요');
const findBodyField = () => screen.findByPlaceholderText<HTMLTextAreaElement>('내용을 입력해주세요');

const saveNewDraft = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole('button', { name: '임시저장' }));
  await waitFor(() => expect(getAddress()).toBe(DRAFT_ADDRESS));
  await announceAddress();
};

describe('글쓰기 화면', () => {
  beforeEach(() => {
    readPost.mockReset().mockResolvedValue(createPost());
    createDraft.mockReset().mockResolvedValue({ id: POST_ID });
    global.fetch = jest.fn(respond);
  });

  afterEach(() => {
    jest.useRealTimers();
    global.fetch = originalFetch;
  });

  it('새 글을 처음 임시 저장해 주소에 draftId가 생겨도 쓰던 글과 커서 자리가 그대로다', async () => {
    const user = userEvent.setup();
    const postReading = Promise.withResolvers<PostDetailResponse>();
    readPost.mockReturnValue(postReading.promise);
    await openWriteView('/write');
    await user.type(await findTitleField(), '쓰던 제목');
    const bodyField = await findBodyField();
    await user.type(bodyField, '쓰던 본문');
    bodyField.setSelectionRange(2, 2);

    const expectEditorToBeKept = async () => {
      expect(await findTitleField()).toHaveValue('쓰던 제목');
      const keptBodyField = await findBodyField();
      expect(keptBodyField).toHaveValue('쓰던 본문');
      expect(keptBodyField.selectionStart).toBe(2);
    };

    await saveNewDraft(user);

    expect(readPost).toHaveBeenCalled();
    await expectEditorToBeKept();

    await act(async () => postReading.resolve(createPost({ title: '쓰던 제목', content: '쓰던 본문' })));

    await expectEditorToBeKept();
  });

  it('이어 쓰던 글을 고치다가 주소가 /write로 바뀌면 빈 새 글이 열린다', async () => {
    const user = userEvent.setup();
    await openWriteView(DRAFT_ADDRESS);
    expect(await screen.findByDisplayValue('저장한 제목')).toBeInTheDocument();
    await user.type(await findBodyField(), ' 고친 글');

    await changeAddress('/write');

    expect(await findTitleField()).toHaveValue('');
    expect(await findBodyField()).toHaveValue('');
  });

  it('새 글을 처음 임시 저장한 뒤 주소가 /write로 바뀌면 빈 새 글이 열린다', async () => {
    const user = userEvent.setup();
    await openWriteView('/write');
    await user.type(await findBodyField(), '쓰던 본문');
    await saveNewDraft(user);

    await changeAddress('/write');

    expect(await findBodyField()).toHaveValue('');
  });

  it('앞서 임시 저장한 글로 되돌아가면 새로 쓰던 글이 아니라 저장한 글이 열린다', async () => {
    const user = userEvent.setup();
    await openWriteView('/write');
    await user.type(await findBodyField(), '저장한 본문');
    await saveNewDraft(user);
    await changeAddress('/write');
    await user.type(await findBodyField(), '새로 쓰던 글');

    await changeAddress(DRAFT_ADDRESS);

    expect(await findBodyField()).toHaveValue('저장한 본문');
  });

  it('이어 쓰던 임시 저장 글이 다른 탭에서 지워져도 고치던 내용은 남는다', async () => {
    const user = userEvent.setup();
    await openWriteView(DRAFT_ADDRESS);
    expect(await screen.findByDisplayValue('저장한 제목')).toBeInTheDocument();
    await user.type(await findBodyField(), ' 고친 글');
    readPost.mockResolvedValue(null);

    // 다른 탭에서 돌아오면 브라우저가 이 이벤트를 보내고 화면은 글을 다시 읽는다.
    window.dispatchEvent(new Event('visibilitychange'));
    await waitFor(() => expect(getAddress()).toBe('/write'));
    await announceAddress();

    expect(await findTitleField()).toHaveValue('저장한 제목');
    expect(await findBodyField()).toHaveValue('저장한 본문 고친 글');
  });

  it('자동 저장하는 동안 다른 화면으로 나가면, 저장이 끝나도 나간 화면의 주소가 바뀌지 않는다', async () => {
    jest.useFakeTimers();
    const user = userEvent.setup({ delay: null });
    const draftCreation = Promise.withResolvers<{ id: string }>();
    createDraft.mockReturnValue(draftCreation.promise);
    const { unmount } = await openWriteView('/write');
    await user.type(await findBodyField(), '쓰던 본문');
    await act(() => jest.advanceTimersByTimeAsync(AUTO_SAVE_DELAY_MS));
    expect(createDraft).toHaveBeenCalledTimes(1);

    unmount();
    await changeAddress('/search');
    draftCreation.resolve({ id: POST_ID });
    await act(() => jest.advanceTimersByTimeAsync(1000));

    expect(getAddress()).toBe('/search');
  });

  it('자동 저장하는 동안 다른 임시 저장 글을 열면, 저장이 끝나도 연 글의 주소가 바뀌지 않는다', async () => {
    jest.useFakeTimers();
    const user = userEvent.setup({ delay: null });
    const draftCreation = Promise.withResolvers<{ id: string }>();
    createDraft.mockReturnValue(draftCreation.promise);
    await openWriteView('/write');
    await user.type(await findBodyField(), '쓰던 본문');
    await act(() => jest.advanceTimersByTimeAsync(AUTO_SAVE_DELAY_MS));
    expect(createDraft).toHaveBeenCalledTimes(1);

    await changeAddress('/write?draftId=other-id');
    draftCreation.resolve({ id: POST_ID });
    await act(() => jest.advanceTimersByTimeAsync(1000));

    expect(getAddress()).toBe('/write?draftId=other-id');
  });
});
