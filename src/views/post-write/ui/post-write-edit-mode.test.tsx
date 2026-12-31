import { useQuery } from '@tanstack/react-query';
import { act, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterContext } from 'next/dist/shared/lib/router-context.shared-runtime';
import { type NextRouter, Router } from 'next/router';

import { getMessageRepliesQueryKey } from '@/entities/message';
import { getDraftDetailQueryKey } from '@/entities/post-write';
import { getMeQueryKey } from '@/entities/user';
import { ApiError } from '@/shared/api/api-error';
import { customFetch } from '@/shared/api/custom-fetch';
import type { ApiResponsePostDetailResponse, PostDetailResponse } from '@/shared/api/generated';
import { getCreatePostApiUrl, getUpdatePostApiUrl } from '@/shared/api/generated';
import { getQueryClient, ReactQueryProvider } from '@/shared/api/react-query-provider';
import { ModalProvider } from '@/shared/ui/modal';
import { PostWriteView } from '@/views/post-write/ui/post-write-view';

const mockNavigate = jest.fn();
const mockReplace = jest.fn(mockNavigate);
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockNavigate, replace: mockReplace, back: mockNavigate }),
  usePathname: () => '/write',
  useSearchParams: () => new URLSearchParams(window.location.search),
}));
jest.mock('@/shared/api/custom-fetch', () => ({ customFetch: jest.fn() }));

const client = getQueryClient();
const request = jest.mocked(customFetch);
const readPost = jest.fn<Promise<ApiResponsePostDetailResponse>, [string]>();
const me = { id: 'me', name: '나', profileImageUrl: '', isAgent: false };
const author = { ...me, id: 'author', name: '글쓴이' };
const editKey = getDraftDetailQueryKey('a');
const contentPlaceholder = '내용을 입력해주세요';
const saveActions = /^(수정하기|수정 저장|임시 ?저장|발행하기)$/;
const autoSaveDelay = 30_000;
const image = '550e8400-e29b-41d4-a716-446655440000';

function post(overrides: Partial<PostDetailResponse> = {}): ApiResponsePostDetailResponse {
  const data: PostDetailResponse = {
    id: 'a',
    title: '원래 제목',
    content: '원래 본문',
    author: me,
    status: 'PUBLISHED',
    canEdit: true,
    canDelete: true,
    coauthors: [],
    category: { id: 'category', name: '개발', path: '개발', depth: 1, postCount: 1 },
    tags: [{ id: 'tag', name: '테스트' }],
    attachmentPresignedUrls: [],
    readingMinutes: 1,
    viewCount: 0,
    likeCount: 0,
    likeStatus: 'NONE',
    commentCount: 0,
    isRead: false,
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
    ...overrides,
  };
  return { status: 200, message: 'OK', data };
}

beforeEach(() => {
  jest.useFakeTimers();
  client.setQueryData(getMeQueryKey(), { data: me });
  readPost.mockReset().mockResolvedValue(post());
  mockNavigate.mockReset();
  mockReplace.mockClear();
  request.mockReset().mockImplementation(async (url, options) => {
    const detail = url.match(/\/api\/posts\/drafts\/([^/]+)$/);
    if (detail && options?.method === 'GET') return readPost(detail[1]);
    if (options?.method === 'GET') return { data: [] };
    return { data: { id: 'a' } };
  });
});

afterEach(() => {
  client.clear();
  jest.useRealTimers();
});

function openWrite(search = 'postId=a', router: NextRouter | null = null) {
  window.history.replaceState(null, '', `/write?${search}`);
  return render(<PostWriteView />, {
    wrapper: ({ children }) => (
      <ReactQueryProvider>
        <RouterContext.Provider value={router}>
          <ModalProvider>{children}</ModalProvider>
        </RouterContext.Provider>
      </ReactQueryProvider>
    ),
  });
}

function writes() {
  return request.mock.calls
    .filter(([, options]) => options?.method === 'POST' || options?.method === 'PATCH')
    .map(([url, options]) => ({ url, method: options?.method, body: JSON.parse(String(options?.body)) }));
}

async function advance(ms = autoSaveDelay) {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });
}

function change(field: HTMLElement, value: string) {
  fireEvent.change(field, { target: { value } });
}

async function expectBlocked(search = '?postId=a') {
  // 편집기가 잘못 열리면 필수 칸을 채워 유효성 검사가 저장을 막는 경우를 배제한다.
  const fields = screen.queryAllByPlaceholderText<HTMLInputElement | HTMLTextAreaElement>(
    /^(제목을|내용을|카테고리를) 입력해주세요/,
  );
  for (const field of fields) {
    if (!field.value) change(field, '새 입력');
  }
  const actions = screen.queryAllByRole('button', { name: saveActions });
  actions.forEach((button) => fireEvent.click(button));
  await advance();
  expect(writes()).toEqual([]);
  expect(mockNavigate).not.toHaveBeenCalled();
  expect(window.location.search).toBe(search);
  expect(fields).toHaveLength(0);
  expect(actions).toHaveLength(0);
  expect(screen.queryAllByRole('textbox')).toHaveLength(0);
  expect(screen.queryAllByRole('button', { name: saveActions })).toHaveLength(0);
}

async function editTitle() {
  change(await screen.findByDisplayValue('원래 제목'), '바꾼 제목');
  expect(screen.getByPlaceholderText(contentPlaceholder)).toHaveValue('원래 본문');
}

function saveEdit() {
  fireEvent.click(screen.getByRole('button', { name: '수정하기' }));
}

it('draftId보다 postId를 우선하고 고친 글은 5분이 지나도 자동 저장하지 않는다', async () => {
  // Given
  openWrite('draftId=d&postId=a');
  // When
  await editTitle();
  await advance(5 * 60_000);
  // Then
  expect(readPost.mock.calls).toEqual([['a']]);
  expect(writes()).toEqual([]);
  expect(screen.getByRole('button', { name: '수정하기' })).toBeEnabled();
  expect(screen.queryAllByRole('button', { name: /임시저장|발행하기/ })).toHaveLength(0);
});

describe.each(['PUBLISHED', 'PRIVATE'] as const)('%s 글 수정', (status) => {
  it.each([
    ['작성자', me, [author]],
    ['공동 저자', author, [me]],
    ['에이전트 운영자', { ...author, isAgent: true }, []],
  ] as const)('%s는 글 내용과 분류, 이미지만 저장한다', async (_, writer, coauthors) => {
    // Given
    const original = post({
      status,
      author: writer,
      coauthors: [...coauthors],
      organization: writer === me ? { id: 'org', name: '팀' } : undefined,
      thumbnailAttachmentId: image,
      attachmentPresignedUrls: [{ attachmentId: image, presignedUrl: '/cover.png' }],
    });
    readPost.mockResolvedValue(original);
    openWrite('draftId=d&postId=a');
    // When
    await editTitle();
    const content = `바꾼 본문 ![그림](${image})`;
    change(screen.getByPlaceholderText(contentPlaceholder), content);
    saveEdit();
    // Then
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('/posts/a'));
    expect(mockNavigate).toHaveBeenCalledTimes(1);
    const body = {
      title: '바꾼 제목',
      content,
      categoryPath: '개발',
      tags: ['테스트'],
      attachmentIds: [image],
      thumbnailAttachmentId: image,
    };
    expect(writes()).toStrictEqual([{ method: 'PATCH', url: getUpdatePostApiUrl('a'), body }]);
  });
});

it('수정 저장에 성공하면 해당 글의 편집용 캐시가 사라진다', async () => {
  // Given
  const view = openWrite();
  await editTitle();
  expect(client.getQueryData(editKey)).toEqual(post());
  mockNavigate.mockImplementationOnce(() => view.unmount());
  // When
  saveEdit();
  // Then
  await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('/posts/a'));
  expect(client.getQueryState(editKey)).toBeUndefined();
});

it('수정 후 대화를 갱신하는 동안과 글 화면으로 이동할 때 원문을 다시 읽지 않고 편집기를 유지한다', async () => {
  // Given
  const queryKey = getMessageRepliesQueryKey('root', 'root');
  const refresh = Promise.withResolvers<string[]>();
  renderHook(() => useQuery({ queryKey, initialData: [], queryFn: () => refresh.promise }), {
    wrapper: ReactQueryProvider,
  });
  openWrite();
  await editTitle();
  // 원문을 또 읽으면 응답을 보류해 편집기가 로딩 화면으로 바뀌는 순간을 놓치지 않는다.
  readPost.mockReturnValue(new Promise(() => {}));
  const editorState = () => ({
    title: screen.queryByPlaceholderText<HTMLInputElement>('제목을 입력해주세요')?.value,
    content: screen.queryByPlaceholderText<HTMLTextAreaElement>(contentPlaceholder)?.value,
    loading: screen.queryByRole('status', { name: '글을 불러오는 중' }) !== null,
    reads: readPost.mock.calls.length,
  });

  // When
  const patch = Promise.withResolvers<unknown>();
  request.mockReturnValueOnce(patch.promise);
  saveEdit();
  await advance(0);
  expect(writes()).toMatchObject([{ method: 'PATCH', url: getUpdatePostApiUrl('a') }]);
  expect(client.isFetching({ queryKey })).toBe(0);
  patch.resolve({ data: { id: 'a' } });
  await waitFor(() => expect(client.isFetching({ queryKey })).toBe(1));
  await advance(0);
  expect(mockNavigate).not.toHaveBeenCalled();
  const duringRefresh = editorState();
  refresh.resolve([]);
  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/posts/a'));
  await advance(0);

  // Then
  expect(mockNavigate).toHaveBeenCalledTimes(1);
  const expected = { title: '바꾼 제목', content: '원래 본문', loading: false, reads: 1 };
  expect({ duringRefresh, afterReplace: editorState() }).toEqual({ duringRefresh: expected, afterReplace: expected });
});

it.each(['없음', '있음'])('캐시 %s — 새 원문 응답 전에는 입력하거나 저장할 수 없다', async (cache) => {
  // Given
  if (cache === '있음') client.setQueryData(editKey, post({ title: '옛 제목' }));
  const pending = Promise.withResolvers<ApiResponsePostDetailResponse>();
  readPost.mockReturnValue(pending.promise);
  // When
  openWrite();
  // Then
  await expectBlocked();
  expect(readPost).toHaveBeenCalledWith('a');
  pending.resolve(post());
  await editTitle();
});

it.each(['없음', '있음'])('캐시 %s — 조회 실패 후 저장할 수 없고 다시 시도하면 원문이 열린다', async (cache) => {
  // Given
  if (cache === '있음') client.setQueryData(editKey, post({ title: '옛 제목' }));
  readPost.mockRejectedValueOnce(new ApiError({ httpStatus: 500 }));
  // When
  openWrite();
  await advance(0);
  // Then
  await expectBlocked();
  expect(screen.getByText('글을 불러오지 못했어요.')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: '다시 시도' }));
  await editTitle();
  expect(readPost.mock.calls).toEqual([['a'], ['a']]);
});

it.each([
  ['권한을 잃은 내 글', post({ canEdit: false }), '이 글을 고칠 수 없어요', '/posts/a'],
  ['남의 글', post({ author, canEdit: false }), '이 글을 고칠 수 없어요', '/posts/a'],
  ['임시 글', post({ status: 'DRAFT' }), '고칠 글을 찾을 수 없어요', '/'],
  ['404', 404, '고칠 글을 찾을 수 없어요', '/'],
  ['410', 410, '고칠 글을 찾을 수 없어요', '/'],
] as const)('%s 수정 주소를 유지하고 안내와 돌아갈 링크만 보인다', async (_, response, message, href) => {
  // Given
  if (typeof response === 'number') readPost.mockRejectedValue(new ApiError({ httpStatus: response }));
  else readPost.mockResolvedValue(response);
  // When
  openWrite();
  await advance(0);
  // Then
  await expectBlocked();
  expect(screen.getByText(message)).toBeVisible();
  const link = screen.getByRole('link');
  expect(link).toBeVisible();
  expect(link).toHaveAttribute('href', href);
  expect(link).toHaveAccessibleName(href === '/' ? '홈으로 가기' : '글로 돌아가기');
  expect(screen.queryByRole('button')).toBeNull();
});

it('다른 글로 옮기면 먼저 쓰던 글을 새 글 ID로 저장할 수 없다', async () => {
  // Given
  const view = openWrite();
  await editTitle();
  const pending = Promise.withResolvers<ApiResponsePostDetailResponse>();
  readPost.mockReturnValue(pending.promise);
  // When
  window.history.replaceState(null, '', '/write?postId=b');
  view.rerender(<PostWriteView />);
  await expectBlocked('?postId=b');
  expect(readPost).toHaveBeenLastCalledWith('b');
  pending.resolve(post({ id: 'b', title: '다른 제목', content: '다른 본문' }));
  change(await screen.findByDisplayValue('다른 제목'), '두 번째 수정');
  saveEdit();
  // Then
  await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('/posts/b'));
  const body = expect.objectContaining({ title: '두 번째 수정', content: '다른 본문' });
  expect(writes()).toEqual([{ method: 'PATCH', url: getUpdatePostApiUrl('b'), body }]);
});

it.each(['조회 실패', '권한 상실'])('수정 중 재조회 결과가 %s이면 저장을 막고 입력을 보존한다', async (result) => {
  // Given
  openWrite();
  await editTitle();
  change(screen.getByPlaceholderText(contentPlaceholder), '쓰던 본문');
  if (result === '조회 실패') readPost.mockRejectedValueOnce(new ApiError({ httpStatus: 500 }));
  else readPost.mockResolvedValueOnce(post({ canEdit: false }));
  // When
  await act(() => client.refetchQueries({ queryKey: editKey }));
  await advance(0);
  expect(readPost).toHaveBeenCalledTimes(2);
  screen.queryAllByRole('button', { name: saveActions }).forEach((button) => fireEvent.click(button));
  await advance();
  // Then
  expect(writes()).toEqual([]);
  expect(mockNavigate).not.toHaveBeenCalled();
  expect(window.location.search).toBe('?postId=a');
  await act(() => client.refetchQueries({ queryKey: editKey }));
  await advance(0);
  expect(await screen.findByDisplayValue('바꾼 제목')).toBeVisible();
  expect(screen.getByPlaceholderText(contentPlaceholder)).toHaveValue('쓰던 본문');
});

describe.each([
  ['새 글', '', 'POST', getCreatePostApiUrl()],
  ['임시 글', 'draftId=a', 'PATCH', getUpdatePostApiUrl('a')],
])('%s 작성', (_, search, method, url) => {
  beforeEach(async () => {
    readPost.mockResolvedValue(post({ status: 'DRAFT' }));
    openWrite(search);
    if (search) await editTitle();
    else {
      change(screen.getByPlaceholderText('제목을 입력해주세요'), '바꾼 제목');
      change(screen.getByLabelText(/카테고리/), '개발');
      change(screen.getByPlaceholderText(contentPlaceholder), '새 본문');
    }
  });

  it.each(['30초 후 자동 저장', '임시저장', '발행하기'])('%s 시 작성한 제목과 본문이 저장된다', async (action) => {
    // Given
    const isPublish = action === '발행하기';
    expect(writes()).toEqual([]);
    // When
    if (action === '30초 후 자동 저장') {
      await advance(autoSaveDelay - 1);
      expect(writes()).toEqual([]);
      await advance(1);
    } else fireEvent.click(screen.getByRole('button', { name: action }));
    if (isPublish) {
      await screen.findByText('게시물을 발행할까요?');
      const buttons = screen.getAllByRole('button', { name: '발행하기' });
      expect(buttons).toHaveLength(2);
      fireEvent.click(buttons[1]);
    }
    // Then
    if (isPublish) await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('/posts/a'));
    else {
      await waitFor(() => expect(writes()).toHaveLength(1));
      expect(window.location.search).toBe('?draftId=a');
      expect(screen.getByRole('button', { name: '임시저장' })).toBeEnabled();
      expect(screen.getByRole('button', { name: '발행하기' })).toBeEnabled();
    }
    const body = expect.objectContaining({
      status: isPublish ? 'PUBLISHED' : 'DRAFT',
      title: '바꾼 제목',
      content: search ? '원래 본문' : '새 본문',
    });
    expect(writes()).toEqual([{ method, url, body }]);
  });
});

describe('원문을 확인할 수 없는 화면에서 나가기', () => {
  const address = () => window.location.pathname + window.location.search;
  const editPath = '/write?postId=a';
  const linkRouter: NextRouter = {
    route: '/write',
    pathname: '/write',
    asPath: editPath,
    query: { postId: 'a' },
    basePath: '',
    isLocaleDomain: false,
    isFallback: false,
    isPreview: false,
    isReady: true,
    events: Router.events,
    push: mockNavigate,
    replace: mockReplace,
    back: mockNavigate,
    forward: jest.fn(),
    reload: jest.fn(),
    prefetch: jest.fn().mockResolvedValue(undefined),
    beforePopState: jest.fn(),
  };
  const dialogName = '저장하지 않은 내용을 버리고 나갈까요?';
  const cases = [
    ['조회 실패', 500, '글을 불러오지 못했어요.', '홈으로 가기', '/'],
    ['권한 상실', post({ canEdit: false }), '이 글을 고칠 수 없어요', '글로 돌아가기', '/posts/a'],
    ['404', 404, '고칠 글을 찾을 수 없어요', '홈으로 가기', '/'],
  ] as const;

  // jsdom에서는 Next Link의 라우터 이동과 브라우저에 맡긴 링크 이동 모두 주소에 반영한다.
  function followNativeLink(event: MouseEvent) {
    const link = event.target instanceof Element && event.target.closest('a[href]');
    if (!link || event.defaultPrevented) return;
    event.preventDefault();
    window.history.pushState(null, '', link.getAttribute('href'));
  }

  beforeEach(() => {
    mockNavigate.mockImplementation((href: string) => window.history.pushState(null, '', href));
    window.addEventListener('click', followNativeLink);
  });

  afterEach(() => window.removeEventListener('click', followNativeLink));

  function blockNextRead(response: number | ApiResponsePostDetailResponse) {
    if (typeof response === 'number') readPost.mockRejectedValueOnce(new ApiError({ httpStatus: response }));
    else readPost.mockResolvedValueOnce(response);
  }

  async function refetch(response: number | ApiResponsePostDetailResponse) {
    blockNextRead(response);
    await act(() => client.refetchQueries({ queryKey: editKey }));
    await advance(0);
  }

  function expectHiddenEditor() {
    expect(screen.queryAllByRole('textbox', { hidden: true })).toHaveLength(0);
    const text = /원래 제목|원래 본문|바꾼 제목|쓰던 본문/;
    expect(screen.queryAllByDisplayValue(text)).toHaveLength(0);
    expect(screen.queryAllByText(text)).toHaveLength(0);
  }

  async function askToLeave(name: string) {
    fireEvent.click(screen.getByRole('link', { name }));
    await advance(0);
    expect(address()).toBe(editPath);
    expect(mockNavigate).not.toHaveBeenCalled();
    const dialog = await screen.findByRole('alertdialog', { name: dialogName });
    expect(dialog).toBeVisible();
    expect(dialog).toHaveAttribute('data-slot', 'alert-dialog-content');
    return within(dialog);
  }

  it.each(cases)(
    '%s 후에는 나가기를 취소하면 안내가 남고 확인해야 이동한다',
    async (_, response, message, name, href) => {
      // Given
      openWrite('postId=a', linkRouter);
      await editTitle();
      change(screen.getByPlaceholderText(contentPlaceholder), '쓰던 본문');
      await refetch(response);
      expect(screen.getByText(message)).toBeVisible();
      expectHiddenEditor();

      // When
      const dialog = await askToLeave(name);
      expectHiddenEditor();
      fireEvent.click(dialog.getByRole('button', { name: '계속 머무르기' }));

      // Then
      await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
      expect(address()).toBe(editPath);
      expect(mockNavigate).not.toHaveBeenCalled();
      expect(screen.getByText(message)).toBeVisible();
      expectHiddenEditor();
      const reopened = await askToLeave(name);
      fireEvent.click(reopened.getByRole('button', { name: '나가기' }));
      await waitFor(() => expect(address()).toBe(href));
      expect(writes()).toEqual([]);
    },
  );

  it.each(['제목', '본문'])('%s만 고쳐도 나가기를 취소하고 다시 읽으면 입력이 남는다', async (field) => {
    // Given
    openWrite('postId=a', linkRouter);
    const title = await screen.findByDisplayValue('원래 제목');
    if (field === '제목') change(title, '바꾼 제목');
    else change(screen.getByPlaceholderText(contentPlaceholder), '쓰던 본문');
    await refetch(500);

    // When
    const dialog = await askToLeave('홈으로 가기');
    fireEvent.click(dialog.getByRole('button', { name: '계속 머무르기' }));
    fireEvent.click(await screen.findByRole('button', { name: '다시 시도' }));

    // Then
    expect(await screen.findByPlaceholderText('제목을 입력해주세요')).toHaveValue(
      field === '제목' ? '바꾼 제목' : '원래 제목',
    );
    expect(screen.getByPlaceholderText(contentPlaceholder)).toHaveValue(field === '본문' ? '쓰던 본문' : '원래 본문');
    expect(address()).toBe(editPath);
    expect(writes()).toEqual([]);
  });

  describe.each(['처음부터 막힌 경우', '열고 고치지 않은 경우'])('%s', (mode) => {
    it.each(cases)('%s 안내에서 확인 창 없이 바로 이동한다', async (_, response, message, name, href) => {
      // Given
      if (mode === '처음부터 막힌 경우') blockNextRead(response);
      openWrite('postId=a', linkRouter);
      if (mode === '열고 고치지 않은 경우') {
        await screen.findByDisplayValue('원래 제목');
        await refetch(response);
      }
      expect(await screen.findByText(message)).toBeVisible();

      // When
      fireEvent.click(screen.getByRole('link', { name }));

      // Then
      expect(address()).toBe(href);
      expect(screen.queryByRole('alertdialog')).toBeNull();
    });
  });
});

describe('원문을 처음 읽지 못한 뒤 키보드로 다시 시도하기', () => {
  const error = new ApiError({ httpStatus: 500 });

  async function startRetry() {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    const retry = Promise.withResolvers<ApiResponsePostDetailResponse>();
    readPost.mockRejectedValueOnce(error).mockReturnValueOnce(retry.promise);
    openWrite();
    const button = await screen.findByRole('button', { name: '다시 시도' });
    button.focus();
    expect(button).toHaveFocus();

    await user.keyboard('{Enter}');
    await advance(0);
    expect(readPost.mock.calls).toEqual([['a'], ['a']]);
    expect(client.isFetching({ queryKey: editKey })).toBe(1);
    return { button, retry };
  }

  it('다시 읽는 동안 안내와 같은 버튼이 남고 버튼은 비활성화된다', async () => {
    // Given / When
    const { button } = await startRetry();

    // Then
    expect(screen.getByText('글을 불러오지 못했어요.')).toBeVisible();
    expect(screen.getByRole('button', { name: '다시 시도' })).toBe(button);
    expect(button).toBeVisible();
    expect(button).toHaveAttribute('aria-disabled', 'true');
  });

  it('다시 읽기에 또 실패하면 다시 시도 버튼에 초점이 남고 다시 누를 수 있다', async () => {
    // Given
    const { retry } = await startRetry();

    // When
    retry.reject(error);
    await waitFor(() => expect(client.isFetching({ queryKey: editKey })).toBe(0));
    await advance(0);

    // Then
    const button = screen.getByRole('button', { name: '다시 시도' });
    expect(button).toHaveFocus();
    expect(button).not.toHaveAttribute('aria-disabled', 'true');
    expect(button).toBeEnabled();
  });
});
