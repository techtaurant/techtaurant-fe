import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { createPostListItem } from '@/entities/post-list/testing/create-post-list-item';
import { stubIntersectionObserver } from '@/shared/lib/stub-intersection-observer';
import { OrganizationPostList } from '@/views/organization-detail/ui/organization-post-list';

const originalFetch = global.fetch;
const fetchMock = jest.fn<Promise<Response>, Parameters<typeof fetch>>();

const getCursor = (url: Parameters<typeof fetch>[0]) =>
  new URL(String(url), 'https://api.example.com').searchParams.get('cursor');

const getRequestedCursors = () => fetchMock.mock.calls.map(([url]) => getCursor(url));

const respondWithPosts = (titles: string[], nextCursor: string | null = null) => {
  const content = titles.map((title) => createPostListItem({ id: title, title }));
  return {
    ok: true,
    status: 200,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ data: { content, nextCursor, hasNext: nextCursor !== null, size: 20 } }),
  } as unknown as Response;
};

const respondWithFailure = () =>
  ({ ok: false, status: 500, json: async () => ({ status: 998, data: null, message: '실패' }) }) as unknown as Response;

const renderPostList = () => {
  const { enterViewport } = stubIntersectionObserver();
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <OrganizationPostList organizationId="org-1" />
    </QueryClientProvider>,
  );
  // 화면이 다시 그려지기 전에 같은 신호가 또 올 수 있어 한 번에 두 번 보낸다.
  const reachListEnd = () =>
    act(async () => {
      enterViewport();
      enterViewport();
    });
  return { reachListEnd };
};

describe('조직 글 목록', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    global.fetch = fetchMock;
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
});
