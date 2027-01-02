import { dehydrate, hydrate, QueryClient } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import { usePathname } from 'next/navigation';

import { fetchOrganization } from '@/entities/organization';
import { createOrganization } from '@/entities/organization/testing/create-organization';
import { prefetchGetOrganizationPostList } from '@/entities/post-list';
import { createPostListItem } from '@/entities/post-list/testing/create-post-list-item';
import { getMeQueryKey } from '@/entities/user';
import { getGetOrganizationPostsApiInfiniteQueryKey } from '@/shared/api/generated';
import { getQueryClient, ReactQueryProvider } from '@/shared/api/react-query-provider';
import { stubViewportWidth } from '@/shared/lib/stub-viewport-width';
import { TooltipProvider } from '@/shared/ui/tooltip';
import { OrganizationDetailView } from '@/views/organization-detail/ui/organization-detail-view';
import { AppShell } from '@/widgets/app-shell';

jest.mock('next/navigation', () => ({
  usePathname: jest.fn(),
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: jest.fn(), refresh: jest.fn() }),
}));

const organization = createOrganization();
const post = createPostListItem({ authorId: 'me', organization, status: 'PRIVATE' });
const viewer = { id: 'me', name: '하나' };
const postsKey = getGetOrganizationPostsApiInfiniteQueryKey(organization.id);
const client = getQueryClient();
const originalFetch = global.fetch;
const emptyLists = ['/api/users/me/rooms', '/api/users/me/organization-follows', '/api/users/me/organization-invites'];

function reply(data: unknown, status = 200) {
  const response = {
    ok: status === 200,
    status,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ status, data }),
    clone: () => response,
  };
  return response as unknown as Response;
}

function page(inOrganization: boolean) {
  jest.mocked(usePathname).mockReturnValue(inOrganization ? `/orgs/${organization.id}` : '/search');
  return (
    <ReactQueryProvider>
      <TooltipProvider>
        <AppShell>
          {inOrganization ? <OrganizationDetailView organizationId={organization.id} /> : '다른 화면'}
        </AppShell>
      </TooltipProvider>
    </ReactQueryProvider>
  );
}

async function openOrganization() {
  stubViewportWidth(1440);
  const login = Promise.withResolvers<Response>();
  const me = jest.fn().mockReturnValue(login.promise);
  const pending = Promise.withResolvers<Response>();
  const posts = jest
    .fn()
    .mockResolvedValueOnce(reply({ content: [post], nextCursor: null }))
    .mockReturnValue(pending.promise);
  const detail = jest.fn().mockResolvedValue(reply(organization));
  global.fetch = async (url) => {
    const { pathname } = new URL(String(url));
    if (pathname === '/api/users/me') return me();
    if (pathname === `/open-api/organizations/${organization.id}`) return detail();
    if (pathname === `/open-api/organizations/${organization.id}/posts`) return posts();
    if (pathname === '/api/notifications/unread-count') return reply({ unreadCount: 0 });
    if (emptyLists.includes(pathname)) return reply([]);
    throw new Error(`뜻밖의 요청: ${pathname}`);
  };

  const server = new QueryClient();
  const params = { organizationId: organization.id };
  await Promise.all([fetchOrganization(server, params), prefetchGetOrganizationPostList(server, params)]);
  hydrate(client, dehydrate(server));
  const { rerender } = render(page(true));
  expect(screen.getByText(post.title)).toBeVisible();
  expect(me).toHaveBeenCalled();
  await act(async () => login.resolve(reply(viewer)));
  await screen.findByText('참여한 방이 없어요');
  expect(screen.getByText(post.title)).toBeVisible();
  expect(posts).toHaveBeenCalledTimes(1);

  async function changeViewer(event: string) {
    const logout = event === '401';
    me.mockResolvedValue(logout ? reply(null, 401) : reply({ id: 'other', name: '두리' }));
    detail.mockResolvedValue(reply({ ...organization, name: '새 조직 이름' }));
    await act(async () => client.refetchQueries({ queryKey: getMeQueryKey() }));
    if (logout) await waitFor(() => expect(screen.queryByText('참여한 방이 없어요')).not.toBeInTheDocument());
    else await screen.findByRole('button', { name: '두리 내 프로필' });
  }

  return { rerender, me, posts, pending, changeViewer };
}

afterEach(() => {
  client.clear();
  global.fetch = originalFetch;
});

it('처음 로그인을 확인하고 같은 계정을 다시 읽어도 서버에서 받은 조직 글을 다시 요청하지 않는다', async () => {
  const { me, posts } = await openOrganization();
  me.mockResolvedValue(reply({ ...viewer, name: '새 이름' }));
  await act(async () => client.refetchQueries({ queryKey: getMeQueryKey() }));
  await screen.findByRole('button', { name: '새 이름 내 프로필' });
  expect(screen.getByText(post.title)).toBeVisible();
  expect(posts).toHaveBeenCalledTimes(1);
});

describe.each(['계정 전환', '401'])('%s 뒤 조직 글', (event) => {
  it.each([
    { route: '조직 화면을 열어 둔 채', away: false },
    { route: '다른 화면에서 조직으로 돌아와', away: true },
  ])('$route 새 목록을 기다리거나 읽지 못해도 이전 글이 남지 않는다', async ({ away }) => {
    // Given
    const { rerender, posts, pending, changeViewer } = await openOrganization();
    if (away) {
      rerender(page(false));
      expect(screen.queryByText(post.title)).not.toBeInTheDocument();
    }

    // When
    await changeViewer(event);
    if (away) rerender(page(true));
    else await screen.findByRole('heading', { name: '새 조직 이름' });
    const showsPost = () => !!screen.queryByText(post.title);
    const before = showsPost();
    // 첫 쪽이 아직 최신이면 자동으로 다시 읽지 않으므로 대기와 실패도 재현한다.
    await act(async () => {
      void client.refetchQueries({ queryKey: postsKey, type: 'active' }, { cancelRefetch: false });
    });
    expect(posts.mock.calls.length).toBeGreaterThan(1);
    expect(client.isFetching({ queryKey: postsKey })).toBe(1);
    const during = showsPost();
    await act(async () => pending.resolve(reply(null, 500)));

    // Then
    await waitFor(() => expect(client.getQueryState(postsKey)?.status).toBe('error'));
    expect([before, during, showsPost()]).toEqual([false, false, false]);
    expect(await screen.findByText('글을 불러오지 못했어요.')).toBeVisible();
  });

  it('다른 화면에 있는 동안 방문했던 모든 조직의 글 목록을 비운다', async () => {
    const { rerender, changeViewer } = await openOrganization();
    const otherKey = getGetOrganizationPostsApiInfiniteQueryKey('01a2bde1-eca1-7b2e-90d1-22150c7d3918');
    client.setQueryData(otherKey, client.getQueryData(postsKey));
    rerender(page(false));
    const hasLists = () => [postsKey, otherKey].map((key) => client.getQueryData(key) !== undefined);
    expect(hasLists()).toEqual([true, true]);

    await changeViewer(event);

    expect(hasLists()).toEqual([false, false]);
  });
});
