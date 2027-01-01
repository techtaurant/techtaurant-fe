import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import { usePathname } from 'next/navigation';
import { Profiler, type ReactNode } from 'react';

import { createOrganization } from '@/entities/organization/testing/create-organization';
import { createPostListItem } from '@/entities/post-list/testing/create-post-list-item';
import { getMeQueryKey } from '@/entities/user';
import { LoginRequired } from '@/features/auth';
import { getGetOrganizationPostsApiInfiniteQueryKey } from '@/shared/api/generated';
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
const postsKey = getGetOrganizationPostsApiInfiniteQueryKey(organization.id);
const minute = 60_000;
const client = new QueryClient({ defaultOptions: { queries: { staleTime: minute, retry: false } } });
const originalFetch = global.fetch;
const emptyLists = ['/api/users/me/rooms', '/api/users/me/organization-follows', '/api/users/me/organization-invites'];
const passTime = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));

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

function page(path: string, children: ReactNode) {
  jest.mocked(usePathname).mockReturnValue(path);
  return (
    <QueryClientProvider client={client}>
      <TooltipProvider>{children}</TooltipProvider>
    </QueryClientProvider>
  );
}

const organizationPage = (observe?: () => void) =>
  page(
    `/orgs/${organization.id}`,
    <AppShell>
      <Profiler id="조직 글" onRender={() => observe?.()}>
        <OrganizationDetailView organizationId={organization.id} />
      </Profiler>
    </AppShell>,
  );

afterEach(() => {
  client.clear();
  global.fetch = originalFetch;
  jest.useRealTimers();
});

async function leaveOrganization() {
  jest.useFakeTimers();
  stubViewportWidth(1440);
  const pending = Promise.withResolvers<Response>();
  const me = jest.fn().mockResolvedValue(reply({ id: 'me', name: '하나' }));
  const posts = jest
    .fn()
    .mockResolvedValueOnce(reply({ content: [post], nextCursor: null }))
    .mockReturnValue(pending.promise);
  global.fetch = async (url) => {
    const { pathname } = new URL(String(url));
    if (pathname === '/api/users/me') return me();
    if (pathname === `/open-api/organizations/${organization.id}`) return reply(organization);
    if (pathname === `/open-api/organizations/${organization.id}/posts`) return posts();
    if (pathname === '/api/notifications/unread-count') return reply({ unreadCount: 0 });
    if (emptyLists.includes(pathname)) return reply([]);
    throw new Error(`뜻밖의 요청: ${pathname}`);
  };
  // 내 정보의 기본 보관 시간인 5분이 지난 뒤에도 글이 남은 경우를 만든다.
  client.setQueryDefaults(postsKey, { gcTime: 10 * minute });
  const { rerender } = render(organizationPage());
  await passTime(10);
  expect(await screen.findByText(post.title)).toBeVisible();
  expect(await screen.findByText('참여한 방이 없어요')).toBeVisible();

  rerender(page('/write', <LoginRequired>글쓰기</LoginRequired>));
  expect(screen.getByText('글쓰기')).toBeVisible();
  expect(screen.queryByTestId('app-shell-content')).not.toBeInTheDocument();
  const commits: { title: boolean; badge: boolean }[] = [];
  const observe = () => {
    commits.push({ title: !!screen.queryByText(post.title), badge: !!screen.queryByText('비공개') });
  };
  return { me, posts, pending, commits, rerender, back: () => rerender(organizationPage(observe)) };
}

it('같은 계정으로 돌아오면 처음부터 첫 쪽이 보이고 다시 요청하지 않는다', async () => {
  const { posts, commits, back } = await leaveOrganization();
  await act(async () => client.refetchQueries({ queryKey: getMeQueryKey() }));
  await passTime(10);
  back();
  await passTime(10);

  expect(commits.length).toBeGreaterThan(0);
  expect(commits.filter(({ title, badge }) => !title || !badge)).toEqual([]);
  expect(screen.getByText(post.title)).toBeVisible();
  expect(posts).toHaveBeenCalledTimes(1);
});

describe.each(['계정 전환', '401'])('앱 셸 밖에서 %s', (event) => {
  it.each([false, true])(
    '조직에 돌아와 새 글을 기다리거나 읽지 못해도 이전 글이 남지 않는다 (내 정보 GC %s)',
    async (gc) => {
      // Given
      const { me, pending, back, commits, rerender } = await leaveOrganization();
      const other = { id: 'other', name: '두리' };

      // When
      if (gc) {
        // 글쓰기에서도 내 정보를 구독하므로 구독이 없는 구간을 따로 둔다.
        rerender(page('/write', null));
        await passTime(6 * minute);
        expect(client.getQueryState(getMeQueryKey())).toBeUndefined();
      } else {
        await passTime(minute + 1);
      }
      expect(client.getQueryData(postsKey)).toBeDefined();
      me.mockResolvedValue(event === '401' ? reply(null, 401) : reply(other));
      if (gc) rerender(page('/write', <LoginRequired>글쓰기</LoginRequired>));
      else await act(async () => client.refetchQueries({ queryKey: getMeQueryKey() }));
      await passTime(10);
      const session = client.getQueryState(getMeQueryKey());
      if (event === '401') expect(session?.error).toMatchObject({ httpStatus: 401 });
      else expect(session?.data).toMatchObject({ data: other });

      back();
      await passTime(10);
      await screen.findByRole('heading', { name: organization.name });
      await passTime(10);
      expect(client.isFetching({ queryKey: postsKey })).toBe(1);
      const during = !!screen.queryByText(post.title);
      await act(async () => pending.resolve(reply(null, 500)));
      await passTime(10);

      // Then
      expect(commits.length).toBeGreaterThan(0);
      expect(commits.filter(({ title, badge }) => title || badge)).toEqual([]);
      expect(client.getQueryState(postsKey)?.status).toBe('error');
      expect([during, !!screen.queryByText(post.title)]).toEqual([false, false]);
      expect(screen.getByText('글을 불러오지 못했어요.')).toBeVisible();
    },
  );
});
