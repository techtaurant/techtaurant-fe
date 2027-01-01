import { dehydrate, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { notFound, useSearchParams } from 'next/navigation';

import { getCommentsQueryKey } from '@/entities/comment';
import { getMessagesQueryKey } from '@/entities/message';
import { getPostListQueryKey } from '@/entities/post-list';
import { createPostListItem } from '@/entities/post-list/testing/create-post-list-item';
import { getSearchPostListQueryKey, getSearchUserListQueryKey } from '@/entities/search';
import {
  getMeQueryKey,
  getMyBannedUsersQueryKey,
  getUserFollowCountsQueryKey,
  getUserFollowersQueryKey,
  getUserFollowingsQueryKey,
  getUserProfileQueryKey,
  startGoogleLogin,
} from '@/entities/user';
import { createUserProfile } from '@/entities/user/testing/create-user-profile';
import { getGetOrganizationPostsApiInfiniteQueryKey, getGetSeriesDetailApiQueryKey } from '@/shared/api/generated';
import { stubViewportWidth } from '@/shared/lib/stub-viewport-width';
import { ModalProvider } from '@/shared/ui/modal';
import { toast, Toaster } from '@/shared/ui/toast';
import { UserDetailView, UserHydrationBoundary } from '@/views/user-detail/ui/user-detail-view';
import { OrganizationQueryReset } from '@/widgets/app-shell';

const mockPush = jest.fn();
const mockReplace = jest.fn();

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace, refresh: jest.fn() }),
  usePathname: () => '/users/author-id',
  useSearchParams: jest.fn(),
  notFound: jest.fn(),
}));
jest.mock('@/entities/user/lib/start-google-login', () => ({ startGoogleLogin: jest.fn() }));
jest.mock('@/entities/category', () => ({
  ...jest.requireActual('@/entities/category'),
  useSearchCategories: () => ({
    data: [
      { id: 'macos-id', name: 'macos', path: 'macos', depth: 1, postCount: 1 },
      { id: 'linux-id', name: 'linux', path: 'linux', depth: 1, postCount: 2 },
    ],
  }),
}));
jest.mock('@/views/user-detail/ui/user-category-sidebar', () => ({
  UserCategorySidebar: ({ isOpen }: { isOpen: boolean }) => (isOpen ? <div aria-label="카테고리 서랍" /> : null),
}));
jest.mock('@/views/user-detail/ui/user-post-list', () => ({
  UserPostList: ({ userId, categoryId }: { userId: string; categoryId?: string }) => (
    <div aria-label="게시물 필터">{`${userId}:${categoryId ?? 'all'}`}</div>
  ),
}));

// 토스트가 화면의 움직임 설정을 묻는데 jsdom에는 없다.
beforeEach(() => stubViewportWidth(1440));

const setSearchParams = (query: string) => {
  jest.mocked(useSearchParams).mockReturnValue(new URLSearchParams(query) as ReturnType<typeof useSearchParams>);
};

const createQueryClient = () => new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });

const createQueryClientWithProfile = (personalPostCount = 0) => {
  const queryClient = createQueryClient();
  const profile = createUserProfile({ id: 'author-id', name: '김하나', personalPostCount });
  queryClient.setQueryData(getUserProfileQueryKey('author-id'), { data: profile });
  return queryClient;
};

const renderView = (queryClient = createQueryClientWithProfile()) =>
  render(
    <QueryClientProvider client={queryClient}>
      <ModalProvider>
        <UserDetailView userId="author-id" />
        <Toaster />
      </ModalProvider>
    </QueryClientProvider>,
  );

describe('사용자 카테고리 URL 선택', () => {
  beforeEach(() => {
    mockPush.mockClear();
    setSearchParams('');
  });

  it('URL의 카테고리를 선택하고 작성자와 카테고리를 게시물 목록에 전달한다', () => {
    setSearchParams('categoryId=macos-id');
    renderView();

    expect(screen.getByRole('button', { name: 'macos 1' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText('게시물 필터')).toHaveTextContent('author-id:macos-id');
  });

  it('카테고리가 없는 URL에서는 전체 글을 선택하고 블로그 탭에 그 사람의 글을 보인다', () => {
    renderView();

    expect(screen.getByRole('button', { name: '전체 글' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('tab', { name: '블로그', selected: true })).toBeInTheDocument();
    expect(within(screen.getByRole('tabpanel')).getByText('아직 블로그 글이 없어요')).toBeInTheDocument();
    expect(screen.queryByLabelText('게시물 필터')).not.toBeInTheDocument();
  });

  it('카테고리 변경 시 기간과 정렬 등 기존 URL 필터를 유지한다', () => {
    setSearchParams('categoryId=macos-id&period=MONTH&sort=VIEW');
    renderView();

    fireEvent.click(screen.getByRole('button', { name: 'linux 2' }));

    expect(mockPush).toHaveBeenCalledWith('/users/author-id?categoryId=linux-id&period=MONTH&sort=VIEW');
  });

  it.each(['categoryId=macos-id&period=MONTH', 'categoryId=macos-id'])(
    '전체 글 선택 시 categoryId만 제거한다 (%s)',
    (query) => {
      setSearchParams(query);
      renderView();

      fireEvent.click(screen.getByRole('button', { name: '전체 글' }));

      expect(mockPush).toHaveBeenCalledWith(
        query.includes('period') ? '/users/author-id?period=MONTH' : '/users/author-id',
      );
    },
  );
});

describe('기간과 정렬이 붙은 옛 주소', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('기간과 정렬 버튼이 없고, 글도 두 값으로 거르지 않는다', () => {
    const fetchMock = jest.fn<Promise<Response>, Parameters<typeof fetch>>(() => new Promise(() => {}));
    global.fetch = fetchMock;
    setSearchParams('period=MONTH&sort=VIEW');

    renderView(createQueryClientWithProfile(1));

    expect(screen.queryByRole('button', { name: '30일' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '조회순' })).not.toBeInTheDocument();
    const requestedUrls = fetchMock.mock.calls.map(([url]) => new URL(String(url)));
    const postRequests = requestedUrls.filter(({ pathname }) => pathname.endsWith('/posts'));
    expect(postRequests.map(({ search }) => search)).toEqual(['?publishTarget=PERSONAL']);
  });
});

describe('좁은 화면의 카테고리 서랍', () => {
  it('"카테고리 보기"를 누르면 카테고리 서랍이 열린다', async () => {
    setSearchParams('');
    renderView();
    expect(screen.queryByLabelText('카테고리 서랍')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '카테고리 보기' }));

    expect(await screen.findByLabelText('카테고리 서랍')).toBeInTheDocument();
  });
});

describe('프로필을 읽는 동안과 읽지 못했을 때', () => {
  const originalFetch = global.fetch;

  const respondWithFailure = (httpStatus: number) => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: httpStatus,
      json: async () => ({ status: 998, data: null, message: '실패' }),
    });
  };

  beforeEach(() => {
    jest.mocked(notFound).mockClear();
    setSearchParams('');
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('프로필을 읽는 동안 불러오는 중이라고 알리는 머리와 탭의 뼈대를 보인다', () => {
    global.fetch = () => new Promise<Response>(() => {});

    renderView(createQueryClient());

    expect(screen.getByRole('status', { name: '프로필을 불러오는 중' })).toBeInTheDocument();
    const tabsSkeleton = screen.getByTestId('profile-tabs-skeleton');
    expect(within(tabsSkeleton).getByRole('status', { name: '글을 불러오는 중' })).toBeInTheDocument();
  });

  it('프로필을 읽지 못하면 실패했다고 알리고 다시 시도할 수 있게 한다', async () => {
    respondWithFailure(500);

    renderView(createQueryClient());

    expect(await screen.findByText('프로필을 불러오지 못했어요.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '다시 시도' })).toBeInTheDocument();
    expect(notFound).not.toHaveBeenCalled();
  });

  it('"다시 시도"를 누르면 다시 읽는 동안에도, 또 실패한 뒤에도 그 버튼에 포커스가 남는다', async () => {
    respondWithFailure(500);
    renderView(createQueryClient());
    const retryButton = await screen.findByRole('button', { name: '다시 시도' });
    const waitForScreenUpdate = () => act(async () => new Promise<void>((resolve) => setTimeout(resolve)));
    let failRetry = () => {};
    const retryFetchMock = jest.fn().mockReturnValue(
      new Promise((_, reject) => {
        failRetry = () => reject(new TypeError('Failed to fetch'));
      }),
    );
    global.fetch = retryFetchMock;

    retryButton.focus();
    fireEvent.click(retryButton);
    await waitForScreenUpdate();

    expect(retryFetchMock).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: '다시 시도' })).toHaveFocus();

    failRetry();
    await waitForScreenUpdate();

    expect(screen.getByRole('button', { name: '다시 시도' })).toHaveFocus();
  });

  it('로그인을 갱신하고 다시 보낸 요청이 없는 사용자라는 응답(404)을 받으면 없는 화면으로 보낸다', async () => {
    const createResponse = (httpStatus: number, customStatusCode: number) => {
      const response = {
        ok: httpStatus === 200,
        status: httpStatus,
        clone: () => response,
        json: async () => ({ status: customStatusCode, data: null, message: '' }),
      };
      return response;
    };
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce(createResponse(401, 3003))
      .mockResolvedValueOnce(createResponse(200, 200))
      .mockResolvedValueOnce(createResponse(404, 4001));
    global.fetch = fetchMock;

    renderView(createQueryClient());

    await waitFor(() => expect(notFound).toHaveBeenCalled());
    expect(fetchMock.mock.calls.map(([input]) => new URL(input).pathname)).toEqual([
      '/open-api/users/author-id',
      '/open-api/auth/refresh',
      '/open-api/users/author-id',
    ]);
  });

  it('이미 보이는 머리는 프로필을 다시 읽지 못해도 남는다', async () => {
    respondWithFailure(500);
    const queryClient = createQueryClientWithProfile();
    renderView(queryClient);

    await act(async () => {
      await queryClient.invalidateQueries({ queryKey: getUserProfileQueryKey('author-id') });
      // 조회 결과는 다음 차례에 화면에 반영된다.
      await new Promise<void>((resolve) => setTimeout(resolve));
    });

    expect(queryClient.getQueryState(getUserProfileQueryKey('author-id'))?.status).toBe('error');
    expect(screen.getByRole('heading', { level: 1, name: '김하나' })).toBeInTheDocument();
  });
});

describe('프로필에서 차단과 차단 해제', () => {
  const PROFILE_REQUEST = 'GET /open-api/users/author-id';
  const BLOCK_REQUEST = 'POST /api/users/author-id/ban';
  const UNBLOCK_REQUEST = 'DELETE /api/users/author-id/ban';
  const originalFetch = global.fetch;
  const me = { id: 'my-id', name: '나연주' };
  let isBanned: boolean;
  let requests: string[];
  let failingRequest: string | undefined;
  let heldRequest: string | undefined;

  const respond: typeof fetch = async (input, { method = 'GET' } = {}) => {
    const request = `${method} ${new URL(String(input)).pathname}`;
    requests.push(request);
    if (request === heldRequest) await new Promise(() => {});
    if (request.endsWith('/ban') && request !== failingRequest) isBanned = request === BLOCK_REQUEST;
    const data = {
      'GET /api/users/me': me,
      [PROFILE_REQUEST]: createUserProfile({ id: 'author-id', name: '김하나', isBanned }),
    }[request];
    const status = request === failingRequest ? 500 : 200;
    return {
      ok: status === 200,
      status,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ status, message: '', data: data ?? [] }),
    } as Response;
  };

  beforeAll(() => {
    // Base UI는 메뉴 항목을 고를 때 PointerEvent를 만드는데 jsdom에는 PointerEvent가 없다.
    Object.defineProperty(window, 'PointerEvent', { configurable: true, value: MouseEvent });
  });

  beforeEach(() => {
    setSearchParams('');
    isBanned = true;
    requests = [];
    failingRequest = undefined;
    heldRequest = undefined;
    global.fetch = respond;
  });

  afterEach(() => {
    global.fetch = originalFetch;
    act(() => void toast.dismiss());
  });

  it.each(['다른 사람', null])('조회자가 %s로 바뀌면 이전 서버 응답의 비공개 글이 남지 않는다', async (id) => {
    const client = createQueryClient();
    isBanned = false;
    client.setQueryData(getMeQueryKey(), { data: { id: 'author-id' } });
    const server = createQueryClientWithProfile(1);
    const key = [...getPostListQueryKey(), 'user', 'author-id', { publishTarget: 'PERSONAL' }];
    const content = [createPostListItem({ title: '나만 읽는 글', status: 'PRIVATE' })];
    server.setQueryData(key, { pages: [{ data: { content } }], pageParams: [undefined] });
    render(
      <QueryClientProvider client={client}>
        <OrganizationQueryReset />
        <UserHydrationBoundary serverViewerId="author-id" state={dehydrate(server)}>
          <UserDetailView userId="author-id" />
        </UserHydrationBoundary>
      </QueryClientProvider>,
    );
    expect(screen.getByText('나만 읽는 글')).toBeVisible();
    act(() => {
      client.setQueryData(getMeQueryKey(), { data: id ? { id } : null });
    });
    await screen.findByText('아직 블로그 글이 없어요');
    expect(screen.queryByText('나만 읽는 글')).not.toBeInTheDocument();
    expect(client.getQueryData(key)).toBeUndefined();
  });

  const openProfile = async () => {
    const queryClient = createQueryClient();
    queryClient.setQueryData(getMeQueryKey(), { data: me });
    renderView(queryClient);
    return { queryClient, unblockButton: await screen.findByRole('button', { name: '차단 해제' }) };
  };
  // "더 보기"에서 확인 창을 열고 창의 "차단하기"를 돌려준다.
  const openBlockDialog = async () => {
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: '더 보기' }));
    await user.click(await screen.findByRole('menuitem', { name: '차단하기' }));
    const blockDialog = await screen.findByRole('alertdialog', { name: '이 사용자를 차단할까요?' });
    return within(blockDialog).getByRole('button', { name: '차단하기' });
  };
  const isBlockedScreen = () => screen.queryByText('차단한 사용자예요') !== null;
  // 확인 창이 열려 있으면 뒤의 화면이 가려지므로 가려진 탭도 찾는다.
  const isPostListShown = () => screen.queryByRole('tabpanel', { hidden: true }) !== null;

  it('이름은 그대로 보이고, 팔로우 대신 "차단 해제"만 있으며, 글 목록 자리에 안내가 있다', async () => {
    await openProfile();

    expect(screen.getByRole('heading', { level: 1, name: '김하나' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^(더 보기|팔로우|차단)$/ })).not.toBeInTheDocument();
    expect(isBlockedScreen()).toBe(true);
    expect(screen.getByText('차단을 해제하면 글과 메시지를 다시 볼 수 있어요.')).toBeInTheDocument();
    expect(isPostListShown()).toBe(false);
  });

  it('"차단 해제"를 누르면 팔로우와 글 목록이 돌아오고, 포커스가 "팔로우"로 이어진다', async () => {
    const { unblockButton } = await openProfile();
    unblockButton.focus();

    fireEvent.click(unblockButton);

    expect(await screen.findByRole('button', { name: '팔로우' })).toHaveFocus();
    expect(isPostListShown()).toBe(true);
    expect(isBlockedScreen()).toBe(false);
  });

  it.each([
    ['늦어도', () => (heldRequest = PROFILE_REQUEST)],
    ['실패해도', () => (failingRequest = PROFILE_REQUEST)],
  ])('푼 뒤에 프로필을 다시 읽는 요청이 %s 차단한 화면이 다시 나타나지 않는다', async (_, breakProfileRequest) => {
    const { unblockButton } = await openProfile();
    breakProfileRequest();

    fireEvent.click(unblockButton);
    await screen.findByRole('button', { name: '팔로우' });
    await waitFor(() => expect(requests.filter((request) => request === PROFILE_REQUEST)).toHaveLength(2));
    await act(() => new Promise<void>((resolve) => setTimeout(resolve)));

    expect(isBlockedScreen()).toBe(false);
    expect(isPostListShown()).toBe(true);
  });

  it('푼 뒤에 프로필을 다시 읽는 동안에는 글이 없다고 하지 않고 뼈대를 보이며, 다시 읽으면 글이 나온다', async () => {
    const createResponse = (data: object) =>
      ({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ status: 200, message: '', data }),
      }) as Response;
    // 서버는 내가 차단한 사람의 개인 글을 글 수에서 뺀다. 푼 뒤에 다시 읽어야 글 수가 돌아온다.
    const unblockedProfile = createUserProfile({ id: 'author-id', name: '김하나', personalPostCount: 1 });
    const content = [createPostListItem({ title: '다시 보이는 글' })];
    let sendProfile = () => {};
    const profileReleased = new Promise<void>((resolve) => (sendProfile = resolve));
    const { unblockButton } = await openProfile();
    global.fetch = async (input, init) => {
      const { pathname } = new URL(String(input));
      if (pathname === '/open-api/users/author-id/posts') return createResponse({ content, nextCursor: null });
      if (pathname !== '/open-api/users/author-id') return respond(input, init);
      await profileReleased;
      return createResponse(unblockedProfile);
    };

    fireEvent.click(unblockButton);
    await screen.findByRole('button', { name: '팔로우' });

    expect(screen.queryByText('아직 블로그 글이 없어요')).not.toBeInTheDocument();
    expect(screen.getByRole('status', { name: '글을 불러오는 중' })).toBeInTheDocument();

    await act(async () => sendProfile());

    expect(await screen.findByRole('link', { name: '블로그 글 다시 보이는 글' })).toBeInTheDocument();
  });

  it('차단한 적이 없으면, 글이 없는 사람을 팔로우해 프로필을 다시 읽는 동안에도 빈 안내가 그대로다', async () => {
    isBanned = false;
    const queryClient = createQueryClient();
    queryClient.setQueryData(getMeQueryKey(), { data: me });
    renderView(queryClient);
    const followButton = await screen.findByRole('button', { name: '팔로우' });
    await waitFor(() => expect(followButton).toBeEnabled());
    heldRequest = PROFILE_REQUEST;

    fireEvent.click(followButton);
    await waitFor(() => expect(requests.filter((request) => request === PROFILE_REQUEST)).toHaveLength(2));
    await act(() => new Promise<void>((resolve) => setTimeout(resolve)));

    expect(screen.getByText('아직 블로그 글이 없어요')).toBeInTheDocument();
    expect(screen.queryByRole('status', { name: '글을 불러오는 중' })).not.toBeInTheDocument();
  });

  it('풀지 못하면 그렇다고 알리고 화면은 그대로다', async () => {
    failingRequest = UNBLOCK_REQUEST;
    const { unblockButton } = await openProfile();

    fireEvent.click(unblockButton);

    expect(
      await screen.findByText('김하나님의 차단을 해제하지 못했어요. 잠시 후 다시 시도해 주세요.'),
    ).toBeInTheDocument();
    expect(unblockButton).toBeInTheDocument();
    expect(isBlockedScreen()).toBe(true);
  });

  describe('차단 해제가 404로 끝날 때', () => {
    const respondToUnblockWith404 = (customStatusCode: number) => {
      global.fetch = async (input, init) =>
        init?.method === 'DELETE'
          ? ({
              ok: false,
              status: 404,
              json: async () => ({ status: customStatusCode, message: '', data: null }),
            } as Response)
          : respond(input, init);
    };

    it('다른 탭에서 이미 풀었으면 실패라고 알리지 않고, 프로필을 다시 읽어 팔로우와 글 목록이 돌아온다', async () => {
      const { unblockButton } = await openProfile();
      isBanned = false;
      respondToUnblockWith404(1005);

      fireEvent.click(unblockButton);

      expect(await screen.findByRole('button', { name: '팔로우' })).toBeInTheDocument();
      expect(isPostListShown()).toBe(true);
      await waitFor(() => expect(requests.filter((request) => request === PROFILE_REQUEST)).toHaveLength(2));
      expect(isBlockedScreen()).toBe(false);
      expect(screen.queryByText(/차단을 해제하지 못했어요/)).not.toBeInTheDocument();
    });

    it('까닭이 다르면 풀지 못했다고 알리고 화면은 그대로다', async () => {
      const { unblockButton } = await openProfile();
      respondToUnblockWith404(404);

      fireEvent.click(unblockButton);

      expect(await screen.findByText(/차단을 해제하지 못했어요/)).toBeInTheDocument();
      expect(isBlockedScreen()).toBe(true);
    });
  });

  it('"차단 해제"를 빠르게 두 번 눌러도 요청은 한 번이다', async () => {
    const { unblockButton } = await openProfile();

    fireEvent.click(unblockButton);
    fireEvent.click(unblockButton);
    await screen.findByRole('button', { name: '팔로우' });

    expect(requests.filter((request) => request === UNBLOCK_REQUEST)).toHaveLength(1);
  });

  describe('차단', () => {
    beforeEach(() => {
      isBanned = false;
      mockReplace.mockClear();
      jest.mocked(startGoogleLogin).mockClear();
    });

    const openProfileToBlock = async () => {
      const queryClient = createQueryClient();
      queryClient.setQueryData(getMeQueryKey(), { data: me });
      renderView(queryClient);
      return {
        moreButton: await screen.findByRole('button', { name: '더 보기' }),
        confirmButton: await openBlockDialog(),
      };
    };

    it('차단하면 다른 화면으로 가지 않고 글 목록 대신 안내가 보이며, 포커스가 "차단 해제"로 이어진다', async () => {
      const { moreButton, confirmButton } = await openProfileToBlock();

      fireEvent.click(confirmButton);

      expect(await screen.findByText('김하나님을 차단했어요')).toBeInTheDocument();
      expect(isBlockedScreen()).toBe(true);
      expect(isPostListShown()).toBe(false);
      expect(moreButton).not.toBeInTheDocument();
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
      await waitFor(() => expect(screen.getByRole('button', { name: '차단 해제' })).toHaveFocus());
      expect(mockReplace).not.toHaveBeenCalled();
    });

    it.each([
      ['늦어도', () => (heldRequest = PROFILE_REQUEST)],
      ['실패해도', () => (failingRequest = PROFILE_REQUEST)],
    ])(
      '프로필을 다시 읽는 요청이 %s 창이 닫히고, 차단하기 전 화면이 다시 나타나지 않는다',
      async (_, breakProfileRequest) => {
        const { confirmButton } = await openProfileToBlock();
        breakProfileRequest();

        fireEvent.click(confirmButton);
        await screen.findByText('김하나님을 차단했어요');
        await waitFor(() => expect(requests.filter((request) => request === PROFILE_REQUEST)).toHaveLength(2));
        await act(() => new Promise<void>((resolve) => setTimeout(resolve)));

        expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
        expect(isBlockedScreen()).toBe(true);
        expect(isPostListShown()).toBe(false);
      },
    );

    it('차단하지 못하면 그렇다고 알리고 창과 화면은 그대로다', async () => {
      failingRequest = BLOCK_REQUEST;
      const { confirmButton } = await openProfileToBlock();

      fireEvent.click(confirmButton);

      expect(await screen.findByText('김하나님을 차단하지 못했어요. 잠시 후 다시 시도해 주세요.')).toBeInTheDocument();
      expect(confirmButton).toBeEnabled();
      expect(isBlockedScreen()).toBe(false);
      expect(isPostListShown()).toBe(true);
    });

    it('"차단하기"를 빠르게 두 번 눌러도 요청은 한 번이다', async () => {
      const { confirmButton } = await openProfileToBlock();

      fireEvent.click(confirmButton);
      fireEvent.click(confirmButton);
      await screen.findByText('김하나님을 차단했어요');

      expect(requests.filter((request) => request === BLOCK_REQUEST)).toHaveLength(1);
    });

    it('확인 창에서 취소하면 차단하지 않고 포커스가 "더 보기"로 돌아온다', async () => {
      const { moreButton } = await openProfileToBlock();

      await userEvent.click(screen.getByRole('button', { name: '취소' }));

      await waitFor(() => expect(moreButton).toHaveFocus());
      expect(requests).not.toContain(BLOCK_REQUEST);
    });

    it('로그인하지 않고 "차단하기"를 누르면 확인 창 대신 로그인이 시작된다', async () => {
      failingRequest = 'GET /api/users/me';
      renderView(createQueryClient());
      const user = userEvent.setup();

      await user.click(await screen.findByRole('button', { name: '더 보기' }));
      await user.click(await screen.findByRole('menuitem', { name: '차단하기' }));

      expect(startGoogleLogin).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    });
  });

  it.each([
    ['차단하면', false, '차단 해제'],
    ['풀면', true, '팔로우'],
  ])(
    '%s 메시지, 글이 담긴 목록, 사람 검색 결과, 댓글, 차단한 계정, 나와 그 사람의 프로필과 팔로우를 다시 읽게 한다',
    async (_, isBannedBefore, nextButtonName) => {
      isBanned = isBannedBefore;
      const queryClient = createQueryClient();
      queryClient.setQueryData(getMeQueryKey(), { data: me });
      renderView(queryClient);
      await screen.findByRole('button', { name: isBannedBefore ? '차단 해제' : '팔로우' });
      const getUserQueryKeys = (userId: string) => [
        getUserProfileQueryKey(userId),
        getUserFollowersQueryKey(userId),
        getUserFollowingsQueryKey(userId),
        getUserFollowCountsQueryKey(userId),
      ];
      const outdatedQueryKeys = [
        [...getMessagesQueryKey(), 'read-before'],
        getPostListQueryKey(),
        getSearchPostListQueryKey({ keyword: '인덱스', size: 20 }),
        getSearchUserListQueryKey({ keyword: '김', size: 20 }),
        getGetOrganizationPostsApiInfiniteQueryKey('organization-id'),
        getGetSeriesDetailApiQueryKey('series-id'),
        getCommentsQueryKey(),
        getMyBannedUsersQueryKey(),
        ...getUserQueryKeys(me.id),
        ...getUserQueryKeys('author-id'),
      ];
      const receivedAt = Date.now() - 1000;
      [...outdatedQueryKeys, ...getUserQueryKeys('unrelated-id')].forEach((queryKey) =>
        queryClient.setQueryData(queryKey, (cached: unknown) => cached ?? { data: [] }, { updatedAt: receivedAt }),
      );

      if (isBannedBefore) fireEvent.click(screen.getByRole('button', { name: '차단 해제' }));
      else fireEvent.click(await openBlockDialog());
      await screen.findByRole('button', { name: nextButtonName });

      const isReadAgain = (queryKey: readonly unknown[]) => {
        const { isInvalidated, dataUpdatedAt } = queryClient.getQueryState(queryKey)!;
        return isInvalidated || dataUpdatedAt > receivedAt;
      };
      expect(outdatedQueryKeys.filter((queryKey) => !isReadAgain(queryKey))).toEqual([]);
      expect(getUserQueryKeys('unrelated-id').filter(isReadAgain)).toEqual([]);
    },
  );
});
