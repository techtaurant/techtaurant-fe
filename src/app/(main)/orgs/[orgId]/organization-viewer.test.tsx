import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { usePathname } from 'next/navigation';
import { Profiler, type ReactNode } from 'react';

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

async function visit() {
  stubViewportWidth(1440);
  const me = jest.fn().mockResolvedValue({ data: viewer });
  const pending = Promise.withResolvers<unknown>();
  const browserPosts = jest.fn().mockReturnValue(pending.promise);
  const serverPosts = jest.fn().mockResolvedValue({ data: { content: [post], nextCursor: null } });
  jest.mocked(customFetch).mockImplementation(async (url, options) => {
    const path = new URL(url).pathname;
    const server = options?.cookieHeader === 'session=first';
    if (path === '/api/users/me') return server ? { data: viewer } : me();
    if (path === `/open-api/organizations/${organization.id}`) return { data: server ? managed : organization };
    if (path === `/open-api/organizations/${organization.id}/posts`) return server ? serverPosts() : browserPosts();
    if (path === '/api/notifications/unread-count') return { data: { unreadCount: 0 } };
    if (path === '/api/posts/drafts') return { data: { content: [] } };
    return { data: [] };
  });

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
  return { first, move, readMe, pending, browserPosts, serverPosts };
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
