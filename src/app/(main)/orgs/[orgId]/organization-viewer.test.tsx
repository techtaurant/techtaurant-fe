import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { usePathname } from 'next/navigation';
import { Profiler, type ReactNode } from 'react';
import { renderToString } from 'react-dom/server';

import Page from '@/app/(main)/orgs/[orgId]/page';
import WritePage from '@/app/write/page';
import { getOrganizationQueryKey } from '@/entities/organization';
import { createOrganization } from '@/entities/organization/testing/create-organization';
import { createPostListItem } from '@/entities/post-list/testing/create-post-list-item';
import { getMeQueryKey } from '@/entities/user';
import { ApiError } from '@/shared/api/api-error';
import { customFetch } from '@/shared/api/custom-fetch';
import { getGetOrganizationPostsApiInfiniteQueryKey } from '@/shared/api/generated';
import { getQueryClient, ReactQueryProvider } from '@/shared/api/react-query-provider';
import { stubViewportWidth } from '@/shared/lib/stub-viewport-width';
import { ModalProvider } from '@/shared/ui/modal';
import { TooltipProvider } from '@/shared/ui/tooltip';
import { AppShell } from '@/widgets/app-shell';

const mockRefresh = jest.fn();
jest.mock('next/headers', () => ({ cookies: async () => 'session=first' }));
jest.mock('next/navigation', () => ({
  usePathname: jest.fn(),
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), refresh: mockRefresh }),
}));
jest.mock('@/shared/api/custom-fetch', () => ({ customFetch: jest.fn() }));

const client = getQueryClient();
const organization = createOrganization();
const managed = createOrganization({ viewerRole: 'ADMIN', isFollowing: true });
const viewer = { id: 'first', name: '하나' };
const post = createPostListItem({ organization, authorId: viewer.id, status: 'PRIVATE' });
const postsKey = getGetOrganizationPostsApiInfiniteQueryKey(organization.id);
const address = `/orgs/${organization.id}`;
const serverPage = () =>
  Page({ params: Promise.resolve({ orgId: organization.id }), searchParams: Promise.resolve({}) });
const tick = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));

afterEach(() => {
  client.clear();
  mockRefresh.mockClear();
  jest.mocked(customFetch).mockReset();
});

async function visit(initialError?: Error) {
  stubViewportWidth(1440);
  const me = jest.fn().mockResolvedValue({ data: viewer });
  const serverMe = jest.fn().mockResolvedValue({ data: viewer });
  const serverOrganization = jest.fn().mockResolvedValue({ data: managed });
  const pending = Promise.withResolvers<unknown>();
  const browserPosts = jest.fn().mockReturnValue(pending.promise);
  const serverPosts = jest.fn().mockResolvedValue({ data: { content: [post], nextCursor: null } });
  jest.mocked(customFetch).mockImplementation(async (url, options) => {
    const path = new URL(url).pathname;
    const server = options?.cookieHeader === 'session=first';
    if (path === '/api/users/me') return server ? serverMe() : me();
    if (path === `/open-api/organizations/${organization.id}`)
      return server ? serverOrganization() : { data: organization };
    if (path === `/open-api/organizations/${organization.id}/posts`) return server ? serverPosts() : browserPosts();
    if (path === '/api/notifications/unread-count') return { data: { unreadCount: 0 } };
    if (path === '/api/posts/drafts') return { data: { content: [] } };
    return { data: [] };
  });

  if (initialError) {
    serverMe.mockRejectedValue(initialError);
    me.mockRejectedValue(initialError);
  }
  const first = await serverPage();
  const shell = (path: string, body: ReactNode) => {
    jest.mocked(usePathname).mockReturnValue(path);
    return path === '/write' ? <WritePage /> : <AppShell>{body}</AppShell>;
  };
  const { rerender } = render(shell(address, first), {
    wrapper: ({ children }) => (
      <ReactQueryProvider>
        <TooltipProvider>
          <ModalProvider>{children}</ModalProvider>
        </TooltipProvider>
      </ReactQueryProvider>
    ),
  });
  if (initialError) {
    await waitFor(() => expect(client.getQueryState(getMeQueryKey())?.error).toBe(initialError));
    expect(screen.getByText(post.title)).toBeVisible();
    me.mockResolvedValue({ data: viewer });
    await act(async () => client.refetchQueries({ queryKey: getMeQueryKey() }));
  }
  await screen.findByText('참여한 방이 없어요');
  expect(screen.getByText(post.title)).toBeVisible();
  expect(screen.getByText('비공개')).toBeVisible();
  expect(screen.getByTestId('organization-viewer-role')).toHaveTextContent('관리자');
  expect(screen.getByRole('link', { name: '조직 수정' })).toBeVisible();
  expect(screen.getByRole('button', { name: '팔로잉' })).toHaveAttribute('aria-pressed', 'true');
  expect(browserPosts).not.toHaveBeenCalled();
  expect(mockRefresh).not.toHaveBeenCalled();

  async function readMe(event: string) {
    if (event === '401') me.mockRejectedValue(new ApiError({ httpStatus: 401 }));
    else me.mockResolvedValue({ data: { id: event === '계정 전환' ? 'second' : viewer.id, name: '두리' } });
    await act(async () => client.refetchQueries({ queryKey: getMeQueryKey() }));
    await tick();
    if (event === '401') expect(client.getQueryState(getMeQueryKey())?.error).toMatchObject({ httpStatus: 401 });
    else expect(client.getQueryData(getMeQueryKey())).toMatchObject({ data: { name: '두리' } });
  }

  const move = (path: string, body: ReactNode = null) => rerender(shell(path, body));
  async function failMe(error: Error) {
    me.mockRejectedValue(error);
    await act(async () => client.refetchQueries({ queryKey: getMeQueryKey() }));
    await tick();
    expect(client.getQueryState(getMeQueryKey())?.error).toBe(error);
  }

  return { first, move, readMe, failMe, pending, browserPosts, serverPosts, serverMe, serverOrganization };
}

it('같은 계정의 정보가 갱신되어도 서버 첫 쪽을 복원하고 화면과 글을 다시 요청하지 않는다', async () => {
  const { first, move, readMe, browserPosts } = await visit();
  move('/search');
  await readMe('이름 변경');
  move(address, first);
  await tick();
  expect(screen.getByText(post.title)).toBeVisible();
  expect(screen.getByText('비공개')).toBeVisible();
  expect(browserPosts).not.toHaveBeenCalled();
  expect(mockRefresh).not.toHaveBeenCalled();
});

describe.each(['계정 전환', '401'])('%s 뒤 조직 화면 복원', (event) => {
  it('조직 상세 캐시가 없어도 현재 계정의 역할과 팔로우 상태로 돌아온다', async () => {
    const { first, move, readMe } = await visit();
    move('/search');
    await readMe(event);
    client.removeQueries({ queryKey: getOrganizationQueryKey(organization.id), exact: true });
    const seen = new Set<string>();
    function observe() {
      if (screen.queryByTestId('organization-viewer-role')) seen.add('관리자');
      if (screen.queryByText('조직 수정')) seen.add('조직 수정');
      if (screen.queryByText('팔로잉')) seen.add('팔로잉');
    }
    move(
      address,
      <Profiler id="조직 상세" onRender={observe}>
        {first}
      </Profiler>,
    );
    await screen.findByRole('heading', { name: organization.name });
    expect([...seen]).toEqual([]);
    expect(await screen.findByRole('button', { name: '팔로우' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('조직 화면을 열어 둔 경우에도 라우터를 한 번만 갱신한다', async () => {
    const { readMe } = await visit();
    await readMe(event);
    await tick();
    expect(mockRefresh).toHaveBeenCalledTimes(1);
  });

  it.each(['/search', '/write'])('%s에 있을 때 조직 글을 비우고 라우터를 한 번만 갱신한다', async (path) => {
    const { move, readMe, first } = await visit();
    move(path);
    if (path === '/write') {
      fireEvent.change(screen.getByPlaceholderText('제목을 입력해주세요'), { target: { value: '작성 중인 제목' } });
      fireEvent.change(screen.getByPlaceholderText('내용을 입력해주세요'), { target: { value: '작성 중인 본문' } });
    }
    expect(mockRefresh).not.toHaveBeenCalled();
    await readMe(event);
    move(path);
    await tick();
    if (path === '/write') {
      expect(screen.getByPlaceholderText('제목을 입력해주세요')).toHaveValue('작성 중인 제목');
      expect(screen.getByPlaceholderText('내용을 입력해주세요')).toHaveValue('작성 중인 본문');
    }
    expect(mockRefresh).toHaveBeenCalledTimes(1);
    expect(client.getQueryData(postsKey)).toBeUndefined();
    move(address, first);
    await tick();
    expect(mockRefresh).toHaveBeenCalledTimes(1);
  });

  it.each([
    { path: '/search', late: false },
    { path: '/write', late: false },
    { path: '/search', late: true },
    { path: '/write', late: true },
  ])(
    '$path에서 돌아와 응답을 기다리거나 실패해도 이전 제목과 배지를 그리지 않는다 (늦은 응답 $late)',
    async ({ path, late }) => {
      const { first, move, readMe, pending, serverPosts } = await visit();
      move(path);
      const delayed = Promise.withResolvers<unknown>();
      serverPosts.mockReturnValueOnce(delayed.promise);
      const response = late ? serverPage() : Promise.resolve(first);
      if (late) await waitFor(() => expect(serverPosts).toHaveBeenCalledTimes(2));

      await readMe(event);
      delayed.resolve({ data: { content: [post], nextCursor: null } });
      const seen = new Set<string>();
      // 마지막 화면뿐 아니라 React가 DOM을 갱신한 직후마다 기록한다.
      function observe() {
        for (const text of [post.title, '비공개', '조직 수정', '팔로잉']) if (screen.queryByText(text)) seen.add(text);
        if (screen.queryByTestId('organization-viewer-role')) seen.add('관리자');
      }
      move(
        address,
        <Profiler id="조직 글" onRender={observe}>
          {await response}
        </Profiler>,
      );
      await screen.findByRole('heading', { name: organization.name });
      await act(async () => {
        void client.refetchQueries({ queryKey: postsKey, type: 'active' }, { cancelRefetch: false });
      });
      await tick();
      expect(client.isFetching({ queryKey: postsKey })).toBe(1);
      observe();
      await act(async () => pending.reject(new ApiError({ httpStatus: 500 })));
      await waitFor(() => expect(client.getQueryState(postsKey)?.status).toBe('error'));
      await tick();
      observe();
      expect([...seen]).toEqual([]);
      expect(await screen.findByText('글을 불러오지 못했어요.')).toBeVisible();
      expect(screen.getByRole('button', { name: '팔로우' })).toHaveAttribute('aria-pressed', 'false');
    },
  );
});

const failures = [
  { reason: '500', error: new ApiError({ httpStatus: 500 }) },
  { reason: '네트워크 오류', error: new TypeError('연결 실패') },
];

it.each([...failures, { reason: '401', error: new ApiError({ httpStatus: 401 }) }])(
  '첫 방문의 서버 내 정보 조회 실패 시 HTML에 공개 글 제목이 있다 ($reason)',
  async ({ error }) => {
    const published = createPostListItem({ organization, title: '처음 읽는 글', status: 'PUBLISHED' });
    jest.mocked(customFetch).mockImplementation(async (url) => {
      const path = new URL(url).pathname;
      if (path === '/api/users/me') throw error;
      if (path.endsWith('/posts')) return { data: { content: [published], nextCursor: null } };
      return { data: organization };
    });
    const html = renderToString(<ReactQueryProvider>{await serverPage()}</ReactQueryProvider>);
    expect(html).toContain(`>${published.title}</a>`);
    expect(html).toContain(organization.name);
  },
);

function clearOrganization() {
  client.removeQueries({ queryKey: getOrganizationQueryKey(organization.id), exact: true });
  client.removeQueries({ queryKey: postsKey, exact: true });
}

function observeOrganization() {
  const seen = new Set<string>();
  function observe() {
    for (const text of [post.title, '비공개', '조직 수정', '팔로잉']) if (screen.queryByText(text)) seen.add(text);
    if (screen.queryByTestId('organization-viewer-role')) seen.add('관리자');
  }
  return { seen, observe };
}

describe.each(failures)('내 정보 조회가 $reason일 때', ({ error }) => {
  it('첫 조회가 실패했다가 계정을 확인하면 로그아웃에서 전환한 것으로 보지 않는다', async () => {
    const { browserPosts } = await visit(error);
    expect(browserPosts).not.toHaveBeenCalled();
    expect(mockRefresh).not.toHaveBeenCalled();
  });

  it('확인한 계정이 그대로면 같은 계정의 서버 첫 쪽을 다시 읽지 않는다', async () => {
    const { move, failMe, browserPosts } = await visit();
    move('/search');
    clearOrganization();
    await failMe(error);
    move(address, await serverPage());
    await failMe(error);
    expect(screen.getByText(post.title)).toBeVisible();
    expect(screen.getByText('비공개')).toBeVisible();
    expect(browserPosts).not.toHaveBeenCalled();
    expect(mockRefresh).not.toHaveBeenCalled();
  });

  it.each(['이름 변경', '계정 전환', '401'])(
    '%s 뒤 서버 조회자가 미확정이면 조직과 글을 새로 읽는다',
    async (event) => {
      const { move, readMe, serverMe, browserPosts } = await visit();
      move('/search');
      await readMe(event);
      clearOrganization();
      serverMe.mockRejectedValue(error);
      const { seen, observe } = observeOrganization();
      for (let i = 0; i < 3; i++) {
        move(
          address,
          <Profiler id="조직 조회자" onRender={observe}>
            {await serverPage()}
          </Profiler>,
        );
        await tick();
      }
      await screen.findByRole('heading', { name: organization.name });
      expect([...seen]).toEqual([]);
      expect(await screen.findByRole('button', { name: '팔로우' })).toHaveAttribute('aria-pressed', 'false');
      expect(browserPosts).toHaveBeenCalledTimes(1);
      expect(mockRefresh).toHaveBeenCalledTimes(event === '이름 변경' ? 0 : 1);
    },
  );

  it.each(['계정 전환', '401'])('%s 뒤 내 정보를 다시 읽지 못해도 마지막 조회자만 유지한다', async (event) => {
    const { move, readMe, failMe, serverMe, serverOrganization, serverPosts, browserPosts } = await visit();
    move('/search');
    await readMe(event);
    await failMe(error);
    const { seen, observe } = observeOrganization();
    for (let i = 0; i < 3; i++) {
      move(
        address,
        <Profiler id="조회자 유지" onRender={observe}>
          {await serverPage()}
        </Profiler>,
      );
      await failMe(error);
    }
    expect([...seen]).toEqual([]);
    expect(browserPosts).toHaveBeenCalledTimes(1);
    expect(mockRefresh).toHaveBeenCalledTimes(1);

    move('/search');
    clearOrganization();
    const current = createPostListItem({ organization, title: '현재 조회자의 글' });
    if (event === '401') serverMe.mockRejectedValue(new ApiError({ httpStatus: 401 }));
    else serverMe.mockResolvedValue({ data: { id: 'second' } });
    serverOrganization.mockResolvedValue({ data: organization });
    serverPosts.mockResolvedValue({ data: { content: [current], nextCursor: null } });
    move(address, await serverPage());
    await failMe(error);
    expect(screen.getByText(current.title)).toBeVisible();
    expect(browserPosts).toHaveBeenCalledTimes(1);
    expect(mockRefresh).toHaveBeenCalledTimes(1);
  });
});

describe.each(failures)('첫 브라우저 내 정보 조회부터 $reason일 때', ({ error }) => {
  it.each(['비회원', '관리자'])('%s의 조직 화면과 요청 수가 안정되고 재연결로 복구한다', async (role) => {
    stubViewportWidth(1440);
    const admin = role === '관리자';
    const current = admin ? viewer : { id: 'second', name: '두리' };
    const article = admin ? post : createPostListItem({ organization, title: '공개 글' });
    const me = jest.fn(async (): Promise<{ data: typeof viewer }> => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      throw error;
    });
    jest.mocked(customFetch).mockImplementation(async (url, options) => {
      const path = new URL(url).pathname;
      if (path === '/api/users/me') return options?.cookieHeader ? { data: current } : me();
      if (path.endsWith('/posts')) return { data: { content: [article], nextCursor: null } };
      if (path.endsWith(organization.id)) return { data: admin ? managed : organization };
      if (path === '/api/notifications/unread-count') return { data: { unreadCount: 0 } };
      return { data: [] };
    });
    jest.mocked(usePathname).mockReturnValue(address);
    const { seen, observe } = observeOrganization();
    const first = await serverPage();
    render(
      <ReactQueryProvider>
        <TooltipProvider>
          <ModalProvider>
            <AppShell>
              <Profiler id="조직" onRender={observe}>
                {first}
              </Profiler>
            </AppShell>
          </ModalProvider>
        </TooltipProvider>
      </ReactQueryProvider>,
    );

    const settle = async () => {
      for (let i = 0; i < 10; i++) await act(() => new Promise<void>((resolve) => setTimeout(resolve, 12)));
    };
    await settle();
    const heading = screen.queryByRole('heading', { name: organization.name });
    const count = me.mock.calls.length;
    expect(count).toBeGreaterThan(0);
    await settle();
    expect(me).toHaveBeenCalledTimes(count);
    expect(client.getQueryState(getMeQueryKey())?.error).toBe(error);
    expect(heading).toBeVisible();
    expect(screen.getByRole('heading', { name: organization.name })).toBe(heading);
    expect(!!screen.queryByTestId('organization-viewer-role')).toBe(admin);
    expect(screen.getByText(article.title)).toBeVisible();

    me.mockResolvedValue({ data: current });
    fireEvent(window, new Event('offline'));
    fireEvent(window, new Event('online'));
    await waitFor(() => expect(client.getQueryData(getMeQueryKey())).toEqual({ data: current }));
    expect(screen.getByText(article.title)).toBeVisible();
    if (!admin) expect([...seen]).toEqual([]);
    expect(mockRefresh).not.toHaveBeenCalled();
  });
});

it.each(['members', 'requests'])('%s 탭에는 조직과 조회자만 미리 읽는다', async (tab) => {
  jest.mocked(customFetch).mockResolvedValue({ data: managed });

  await Page({ params: Promise.resolve({ orgId: organization.id }), searchParams: Promise.resolve({ tab }) });

  const paths = jest.mocked(customFetch).mock.calls.map(([url]) => new URL(url).pathname);
  expect(paths.sort()).toEqual(['/api/users/me', `/open-api/organizations/${organization.id}`]);
});
