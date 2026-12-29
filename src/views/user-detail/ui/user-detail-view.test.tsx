import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { notFound, useSearchParams } from 'next/navigation';

import { getUserProfileQueryKey } from '@/entities/user';
import { createUserProfile } from '@/entities/user/testing/create-user-profile';
import { ModalProvider } from '@/shared/ui/modal';
import { UserDetailView } from '@/views/user-detail/ui/user-detail-view';

const mockPush = jest.fn();

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
  usePathname: () => '/users/author-id',
  useSearchParams: jest.fn(),
  notFound: jest.fn(),
}));
jest.mock('@/entities/category', () => ({
  ...jest.requireActual('@/entities/category'),
  useSearchCategories: () => ({
    data: [
      { id: 'macos-id', name: 'macos', path: 'macos', depth: 1, postCount: 1 },
      { id: 'linux-id', name: 'linux', path: 'linux', depth: 1, postCount: 2 },
    ],
  }),
}));
jest.mock('@/views/user-detail/ui/user-profile-header', () => ({
  UserProfileHeader: ({ profile }: { profile: { name: string } }) => <h1>{profile.name}</h1>,
}));
jest.mock('@/features/post-list-filter', () => ({
  ...jest.requireActual('@/features/post-list-filter'),
  PostPeriodFilter: () => null,
  PostSortFilter: () => null,
}));
jest.mock('@/views/user-detail/ui/user-category-sidebar', () => ({
  UserCategorySidebar: ({ isOpen }: { isOpen: boolean }) => (isOpen ? <div aria-label="카테고리 서랍" /> : null),
}));
jest.mock('@/views/user-detail/ui/user-post-list', () => ({
  UserPostList: ({ userId, categoryId }: { userId: string; categoryId?: string }) => (
    <div aria-label="게시물 필터">{`${userId}:${categoryId ?? 'all'}`}</div>
  ),
}));

const setSearchParams = (query: string) => {
  jest.mocked(useSearchParams).mockReturnValue(new URLSearchParams(query) as ReturnType<typeof useSearchParams>);
};

const createQueryClient = () => new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });

const createQueryClientWithProfile = () => {
  const queryClient = createQueryClient();
  queryClient.setQueryData(getUserProfileQueryKey('author-id'), { data: createUserProfile({ name: '김하나' }) });
  return queryClient;
};

const renderView = (queryClient = createQueryClientWithProfile()) =>
  render(
    <QueryClientProvider client={queryClient}>
      <ModalProvider>
        <UserDetailView userId="author-id" />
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

  it('카테고리가 없는 URL에서는 전체 글을 선택한다', () => {
    renderView();

    expect(screen.getByRole('button', { name: '전체 글' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText('게시물 필터')).toHaveTextContent('author-id:all');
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

  it('프로필을 읽는 동안 불러오는 중이라고 알리는 뼈대를 보인다', () => {
    global.fetch = () => new Promise<Response>(() => {});

    renderView(createQueryClient());

    expect(screen.getByRole('status', { name: '프로필을 불러오는 중' })).toBeInTheDocument();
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
