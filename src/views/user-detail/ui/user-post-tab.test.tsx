import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { getPostListQueryKey, removeCachedPost } from '@/entities/post-list';
import { createPostListItem } from '@/entities/post-list/testing/create-post-list-item';
import { createUserProfile } from '@/entities/user/testing/create-user-profile';
import { stubIntersectionObserver } from '@/shared/lib/stub-intersection-observer';
import { UserPostTab } from '@/views/user-detail/ui/user-post-tab';
import { UserProfileTabsSkeleton } from '@/views/user-detail/ui/user-profile-tabs';

const FIRST_PERSONAL_PAGE = '/open-api/users/user-1/posts?publishTarget=PERSONAL';
const NEXT_PERSONAL_PAGE = `${FIRST_PERSONAL_PAGE}&cursor=cursor-2`;
const FIRST_ORGANIZATION_PAGE = '/open-api/users/user-1/posts?publishTarget=ORGANIZATION';
const PERSONAL_SECTION = '개인 블로그 글';
const EMPTY_TITLE = '아직 블로그 글이 없어요';
const LOAD_ERROR_TITLE = '블로그 글을 불러오지 못했어요.';

const originalFetch = global.fetch;
const fetchMock = jest.fn<Promise<Response>, Parameters<typeof fetch>>();

const getRequest = (url: Parameters<typeof fetch>[0]) => {
  const { pathname, search } = new URL(String(url), 'https://api.example.com');
  return pathname + search;
};

const getRequests = () => fetchMock.mock.calls.map(([url]) => getRequest(url));

const respondWithPosts = (titles: string[], nextCursor: string | null = null) => {
  const content = titles.map((title) => createPostListItem({ id: title, title, authorName: '김하나' }));
  return {
    ok: true,
    status: 200,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ data: { content, nextCursor, hasNext: nextCursor !== null, size: 20 } }),
  } as unknown as Response;
};

const respondWithFailure = () =>
  ({ ok: false, status: 500, json: async () => ({ status: 998, data: null, message: '실패' }) }) as unknown as Response;

// 정하지 않은 요청에는 끝까지 응답하지 않는다.
const respondTo = (responses: Record<string, () => Response | Promise<Response>>) => {
  fetchMock.mockImplementation(async (url) => responses[getRequest(url)]?.() ?? new Promise<Response>(() => {}));
};

const renderPostTab = (
  postCounts: { personalPostCount?: number; organizationPostCount?: number },
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } }),
) => {
  const { enterViewport } = stubIntersectionObserver();
  render(
    <QueryClientProvider client={queryClient}>
      <UserPostTab profile={createUserProfile({ id: 'user-1', ...postCounts })} />
    </QueryClientProvider>,
  );
  // 화면이 다시 그려지기 전에 같은 신호가 또 올 수 있어 한 번에 두 번 보낸다.
  const reachListEnd = () =>
    act(async () => {
      enterViewport();
      enterViewport();
    });
  return { queryClient, reachListEnd };
};

const findPost = (title: string) => screen.findByRole('link', { name: `블로그 글 ${title}` });

describe('프로필의 블로그 탭', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    global.fetch = fetchMock;
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it.each([
    { waitingFor: '프로필 탭', personal: 0, organization: 0, blocked: false },
    { waitingFor: '차단 해제 뒤 글 수', personal: 0, organization: 0, blocked: true },
    { waitingFor: '개인 글', personal: 1, organization: 0, blocked: false },
    { waitingFor: '조직 글', personal: 0, organization: 1, blocked: false },
  ])('$waitingFor 대기 중에는 카테고리 자리 없이 글 세 줄만 둔다', ({ personal, organization, blocked }) => {
    respondTo({});
    const profile = createUserProfile({ personalPostCount: personal, organizationPostCount: organization });
    render(
      <QueryClientProvider client={new QueryClient()}>
        {personal || organization || blocked ? (
          <UserPostTab profile={profile} isPostCountFromBlock={blocked} />
        ) : (
          <UserProfileTabsSkeleton />
        )}
      </QueryClientProvider>,
    );

    const loading = screen.getByRole('status', { name: '글을 불러오는 중' });
    expect(screen.queryByTestId('category-rail')).not.toBeInTheDocument();
    expect(screen.queryByTestId('category-button')).not.toBeInTheDocument();
    expect(within(loading).getAllByTestId('post-row-skeleton')).toHaveLength(3);
  });

  it('개인 글과 조직으로 발행한 글을 구역으로 나누고, 글마다 글쓴이를 적지 않는다', async () => {
    respondTo({
      [FIRST_PERSONAL_PAGE]: () => respondWithPosts(['개인 글 1', '개인 글 2']),
      [FIRST_ORGANIZATION_PAGE]: () => respondWithPosts(['조직 글']),
    });
    renderPostTab({ personalPostCount: 2, organizationPostCount: 1 });

    await findPost('조직 글');
    const personalSection = screen.getByRole('region', { name: PERSONAL_SECTION });
    const organizationSection = screen.getByRole('region', { name: '조직으로 발행한 글 1' });
    expect(within(personalSection).getAllByRole('article')).toHaveLength(2);
    expect(within(organizationSection).getAllByRole('article')).toHaveLength(1);
    expect(screen.queryByText(/김하나 ·/)).not.toBeInTheDocument();
  });

  it('개인 글을 끝까지 이어 읽은 뒤에만 조직 글을 부르고 보이며, 다음 쪽은 한 번만 부른다', async () => {
    let sendNextPage = (_response: Response) => {};
    respondTo({
      [FIRST_PERSONAL_PAGE]: () => respondWithPosts(['첫 글'], 'cursor-2'),
      [NEXT_PERSONAL_PAGE]: () => new Promise((resolve) => (sendNextPage = resolve)),
      [FIRST_ORGANIZATION_PAGE]: () => respondWithPosts(['조직 글']),
    });
    const { reachListEnd } = renderPostTab({ personalPostCount: 2, organizationPostCount: 1 });
    await findPost('첫 글');

    await reachListEnd();
    await reachListEnd();
    expect(getRequests()).toEqual([FIRST_PERSONAL_PAGE, NEXT_PERSONAL_PAGE]);
    expect(screen.getAllByRole('region')).toEqual([screen.getByRole('region', { name: PERSONAL_SECTION })]);

    await act(async () => sendNextPage(respondWithPosts(['둘째 글'])));
    expect(await findPost('조직 글')).toBeInTheDocument();
    expect(await findPost('첫 글')).toBeInTheDocument();
    expect(await findPost('둘째 글')).toBeInTheDocument();
    expect(getRequests()).toEqual([FIRST_PERSONAL_PAGE, NEXT_PERSONAL_PAGE, FIRST_ORGANIZATION_PAGE]);
  });

  it('조직 글만 있으면 조직 글 구역만 있고, 글을 읽는 동안에도 제목과 수가 먼저 보인다', async () => {
    let sendPosts = (_response: Response) => {};
    respondTo({ [FIRST_ORGANIZATION_PAGE]: () => new Promise((resolve) => (sendPosts = resolve)) });
    renderPostTab({ organizationPostCount: 1 });

    const organizationSection = screen.getByRole('region', { name: '조직으로 발행한 글 1' });
    expect(within(organizationSection).getByRole('status', { name: '글을 불러오는 중' })).toBeInTheDocument();

    await act(async () => sendPosts(respondWithPosts(['조직 글'])));
    expect(await findPost('조직 글')).toBeInTheDocument();
    expect(screen.getAllByRole('region')).toEqual([organizationSection]);
    expect(getRequests()).toEqual([FIRST_ORGANIZATION_PAGE]);
  });

  it('글이 하나도 없으면 글을 부르지 않고, 없다는 안내와 홈으로 가는 링크 하나를 보인다', () => {
    renderPostTab({});

    expect(screen.getByText(EMPTY_TITLE)).toBeInTheDocument();
    expect(screen.getAllByRole('link')).toEqual([screen.getByRole('link', { name: '홈 피드 보기' })]);
    expect(screen.getByRole('link')).toHaveAttribute('href', '/');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('첫 쪽을 읽는 동안 글 줄의 뼈대를 보이고, 읽지 못하면 글이 없다고 하지 않고 다시 시도할 수 있게 한다', async () => {
    const user = userEvent.setup();
    const respondToFirstPage = jest.fn(() => respondWithPosts(['첫 글'])).mockImplementationOnce(respondWithFailure);
    respondTo({ [FIRST_PERSONAL_PAGE]: respondToFirstPage });
    renderPostTab({ personalPostCount: 1, organizationPostCount: 1 });
    expect(screen.getByRole('status', { name: '글을 불러오는 중' })).toBeInTheDocument();

    expect(await screen.findByText(LOAD_ERROR_TITLE)).toBeInTheDocument();
    expect(screen.queryByText(EMPTY_TITLE)).not.toBeInTheDocument();
    expect(getRequests()).toEqual([FIRST_PERSONAL_PAGE]);

    await user.click(screen.getByRole('button', { name: '다시 시도' }));
    expect(await findPost('첫 글')).toBeInTheDocument();
    expect(screen.queryByText(LOAD_ERROR_TITLE)).not.toBeInTheDocument();
  });

  it.each([
    { section: PERSONAL_SECTION, personalPostCount: 1, organizationPostCount: 0, page: FIRST_PERSONAL_PAGE },
    { section: '조직으로 발행한 글 1', personalPostCount: 0, organizationPostCount: 1, page: FIRST_ORGANIZATION_PAGE },
    { section: '조직으로 발행한 글 1', personalPostCount: 2, organizationPostCount: 1, page: FIRST_ORGANIZATION_PAGE },
  ])(
    '$section 첫 쪽을 Enter로 다시 읽을 때 중복 요청 없이 재실패 뒤에도 초점을 유지한다 (개인 글 $personalPostCount개)',
    async ({ section, personalPostCount, organizationPostCount, page }) => {
      const user = userEvent.setup();
      const first = Promise.withResolvers<Response>();
      const retry = Promise.withResolvers<Response>();
      const readPage = jest
        .fn(() => Promise.resolve(respondWithPosts(['다시 읽은 글'])))
        .mockReturnValueOnce(first.promise)
        .mockReturnValueOnce(retry.promise);
      respondTo({
        [FIRST_PERSONAL_PAGE]: () => respondWithPosts(['첫 글'], 'cursor-2'),
        [NEXT_PERSONAL_PAGE]: () => respondWithPosts(['둘째 글']),
        [page]: readPage,
      });
      const { reachListEnd } = renderPostTab({ personalPostCount, organizationPostCount });
      if (personalPostCount && organizationPostCount) {
        await findPost('첫 글');
        expect(readPage).not.toHaveBeenCalled();
        await reachListEnd();
        await findPost('둘째 글');
      }
      const region = within(await screen.findByRole('region', { name: section }));
      expect(region.getByRole('status', { name: '글을 불러오는 중' })).toBeVisible();
      await act(async () => first.resolve(respondWithFailure()));
      const button = await region.findByRole('button', { name: '다시 시도' });
      button.focus();

      await user.keyboard('{Enter}');
      await waitFor(() => expect(button).toHaveAttribute('aria-disabled', 'true'));
      await user.keyboard('{Enter}');
      expect(button).toBeVisible();
      expect(button).toHaveFocus();
      expect(readPage).toHaveBeenCalledTimes(2);

      await act(async () => retry.resolve(respondWithFailure()));
      await waitFor(() => expect(button).not.toHaveAttribute('aria-disabled', 'true'));
      expect(region.getByRole('button', { name: '다시 시도' })).toBe(button);
      expect(button).toHaveFocus();
      expect(readPage).toHaveBeenCalledTimes(2);
      await user.keyboard('{Enter}');
      expect(await region.findByRole('link', { name: '블로그 글 다시 읽은 글' })).toBeVisible();
      expect(readPage).toHaveBeenCalledTimes(3);
      expect(region.queryByText(LOAD_ERROR_TITLE)).not.toBeInTheDocument();
    },
  );

  it('다음 쪽을 읽지 못하면 앞의 글을 남기고, "다시 시도"를 누를 때만 다시 부르며 연달아 눌러도 한 번만 부른다', async () => {
    const user = userEvent.setup();
    let sendNextPage = (_response: Response) => {};
    const respondToNextPage = jest
      .fn<Response | Promise<Response>, []>(() => new Promise((resolve) => (sendNextPage = resolve)))
      .mockImplementationOnce(respondWithFailure);
    respondTo({
      [FIRST_PERSONAL_PAGE]: () => respondWithPosts(['첫 글'], 'cursor-2'),
      [NEXT_PERSONAL_PAGE]: respondToNextPage,
    });
    const { reachListEnd } = renderPostTab({ personalPostCount: 2 });
    await findPost('첫 글');

    await reachListEnd();
    expect(await screen.findByText(LOAD_ERROR_TITLE)).toBeInTheDocument();
    expect(await findPost('첫 글')).toBeInTheDocument();
    await reachListEnd();
    expect(respondToNextPage).toHaveBeenCalledTimes(1);

    await user.dblClick(screen.getByRole('button', { name: '다시 시도' }));
    expect(respondToNextPage).toHaveBeenCalledTimes(2);
    await act(async () => sendNextPage(respondWithPosts(['둘째 글'])));
    expect(await findPost('둘째 글')).toBeInTheDocument();
    expect(screen.queryByText(LOAD_ERROR_TITLE)).not.toBeInTheDocument();
  });

  it('글 목록을 다시 읽게 하면 이 탭의 글도 다시 읽는다', async () => {
    const respondToFirstPage = jest
      .fn(() => respondWithPosts(['새 글', '첫 글']))
      .mockImplementationOnce(() => respondWithPosts(['첫 글']));
    respondTo({ [FIRST_PERSONAL_PAGE]: respondToFirstPage });
    const { queryClient } = renderPostTab({ personalPostCount: 1 });
    await findPost('첫 글');

    await act(() => queryClient.invalidateQueries({ queryKey: getPostListQueryKey() }));

    expect(await findPost('새 글')).toBeInTheDocument();
  });

  it('글을 지운 뒤 프로필로 돌아오면, 다시 읽는 중에도 지운 글이 없다', async () => {
    const respondToFirstPage = jest
      .fn<Response | Promise<Response>, []>(() => new Promise<Response>(() => {}))
      .mockImplementationOnce(() => respondWithPosts(['지울 글', '남는 글']));
    respondTo({ [FIRST_PERSONAL_PAGE]: respondToFirstPage });
    const { queryClient } = renderPostTab({ personalPostCount: 2 });
    await findPost('지울 글');
    cleanup();

    await removeCachedPost(queryClient, '지울 글');
    renderPostTab({ personalPostCount: 1 }, queryClient);

    expect(screen.getByRole('link', { name: '블로그 글 남는 글' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: '블로그 글 지울 글' })).not.toBeInTheDocument();
    await waitFor(() => expect(respondToFirstPage).toHaveBeenCalledTimes(2));
  });
});
