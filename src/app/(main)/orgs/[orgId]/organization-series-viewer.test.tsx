import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { usePathname } from 'next/navigation';
import { Profiler, type ReactNode } from 'react';

import Page from '@/app/(main)/orgs/[orgId]/page';
import WritePage from '@/app/write/page';
import { createOrganization } from '@/entities/organization/testing/create-organization';
import { createPostListItem } from '@/entities/post-list/testing/create-post-list-item';
import { createSeriesDetail } from '@/entities/series/testing/create-series-detail';
import { createSeriesListItem } from '@/entities/series/testing/create-series-list-item';
import { getMeQueryKey } from '@/entities/user';
import { ApiError } from '@/shared/api/api-error';
import { customFetch } from '@/shared/api/custom-fetch';
import { getGetOrganizationSeriesApiQueryKey, getGetSeriesDetailApiQueryKey } from '@/shared/api/generated';
import { getQueryClient, ReactQueryProvider } from '@/shared/api/react-query-provider';
import { stubViewportWidth } from '@/shared/lib/stub-viewport-width';
import { ModalProvider } from '@/shared/ui/modal';
import { TooltipProvider } from '@/shared/ui/tooltip';
import { AppShell } from '@/widgets/app-shell';

const mockRefresh = jest.fn();
jest.mock('next/headers', () => ({ cookies: async () => 'session=first' }));
jest.mock('next/navigation', () => ({
  usePathname: jest.fn(),
  useSearchParams: () => new URLSearchParams('tab=series'),
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), refresh: mockRefresh }),
}));
jest.mock('@/shared/api/custom-fetch', () => ({ customFetch: jest.fn() }));

const client = getQueryClient();
const org = createOrganization();
const managed = createOrganization({ viewerRole: 'ADMIN' });
const path = `/orgs/${org.id}`;
const viewer = { id: 'first', name: '하나' };
const memberSeries = createSeriesListItem({ id: 'members', title: '조직 이야기' });
const shared = createSeriesListItem({ title: '개발 이야기', postCount: 2 });
const episode = createPostListItem({ title: '첫 번째 원고', status: 'PRIVATE' });
const seriesKey = getGetOrganizationSeriesApiQueryKey(org.id);
const detailKey = getGetSeriesDetailApiQueryKey(shared.id);
const serverPage = () =>
  Page({ params: Promise.resolve({ orgId: org.id }), searchParams: Promise.resolve({ tab: 'series' }) });
const tile = () => screen.findByRole('button', { name: /개발 이야기/ });
const refreshMe = () => act(async () => client.refetchQueries({ queryKey: getMeQueryKey() }));

afterEach(() => {
  client.clear();
  mockRefresh.mockClear();
  jest.mocked(customFetch).mockReset();
});

async function visit(firstError?: Error, unknown = false) {
  stubViewportWidth(1440);
  const me = jest.fn().mockResolvedValue({ data: viewer });
  const serverMe = jest.fn().mockResolvedValue({ data: viewer });
  const serverOrg = jest.fn().mockResolvedValue({ data: managed });
  if (firstError) me.mockRejectedValue(firstError);
  if (unknown) serverMe.mockRejectedValue(firstError);
  const listing = jest.fn().mockResolvedValue({ data: [memberSeries, shared] });
  const detail = jest.fn().mockResolvedValue({ data: createSeriesDetail({ posts: [episode] }) });
  jest.mocked(customFetch).mockImplementation(async (url, options) => {
    const pathname = new URL(url).pathname;
    if (pathname === '/api/users/me') return options?.cookieHeader ? serverMe() : me();
    if (pathname === `/open-api/organizations/${org.id}`) return options?.cookieHeader ? serverOrg() : { data: org };
    if (pathname === `/open-api/organizations/${org.id}/series`) return listing();
    if (pathname === `/open-api/series/${shared.id}`) return detail();
    if (pathname === '/api/notifications/unread-count') return { data: { unreadCount: 0 } };
    if (pathname === '/api/posts/drafts') return { data: { content: [] } };
    return { data: [] };
  });
  const commits: string[][] = [];
  let recording = false;
  const observe = () => {
    if (!recording) return;
    const meState = client.getQueryState<{ data: typeof viewer | null }>(getMeQueryKey());
    if (meState?.status === 'success' && meState.data?.data?.id === viewer.id) return;
    commits.push(
      [memberSeries.title, episode.title, '2편', '조직 수정'].filter((text) => screen.queryAllByText(text).length),
    );
  };
  const shell = (route: string, body?: ReactNode) => {
    jest.mocked(usePathname).mockReturnValue(route);
    if (route === '/write') return <WritePage />;
    return (
      <AppShell>
        <Profiler id="시리즈" onRender={observe}>
          {body}
        </Profiler>
      </AppShell>
    );
  };
  const first = await serverPage();
  const { rerender } = render(shell(path, first), {
    wrapper: ({ children }) => (
      <ReactQueryProvider>
        <TooltipProvider>
          <ModalProvider>{children}</ModalProvider>
        </TooltipProvider>
      </ReactQueryProvider>
    ),
  });
  expect(await screen.findByText(memberSeries.title)).toBeVisible();
  fireEvent.click(await tile());
  expect(await screen.findByText(episode.title)).toBeVisible();
  await waitFor(() => expect(client.getQueryState(getMeQueryKey())?.status).toBe(firstError ? 'error' : 'success'));

  return {
    me,
    serverMe,
    serverOrg,
    listing,
    detail,
    commits,
    first,
    move: (route: string, body?: ReactNode) => rerender(shell(route, body)),
    record: () => {
      recording = true;
    },
  };
}

const failure = new ApiError({ httpStatus: 500 });

describe.each(['계정 전환', '로그아웃', '401'])('%s 뒤 시리즈', (change) => {
  function changeLogin(me: jest.Mock) {
    if (change === '401') me.mockRejectedValue(new ApiError({ httpStatus: 401 }));
    else me.mockResolvedValue({ data: change === '로그아웃' ? null : { id: 'second', name: '두리' } });
  }

  it('목록을 새로 받아도 펼친 회차는 현재 조회자의 응답을 기다린다', async () => {
    const { me, move, first, listing, detail, record, commits } = await visit();
    move('/search');
    client.removeQueries({ queryKey: seriesKey, exact: true });
    expect(client.getQueryData(detailKey)).toBeDefined();
    changeLogin(me);
    await refreshMe();
    await waitFor(() => expect(mockRefresh).toHaveBeenCalledTimes(1));
    listing.mockResolvedValue({ data: [{ ...shared, postCount: 1 }] });
    const pending = Promise.withResolvers<unknown>();
    detail.mockReturnValue(pending.promise);
    record();
    move(path, first);
    fireEvent.click(await tile());
    expect(commits.flat()).toEqual([]);
    expect(await screen.findByRole('status', { name: '회차를 불러오는 중' })).toBeVisible();
    await act(async () => pending.reject(failure));
    expect(await screen.findByText('회차를 불러오지 못했어요.')).toBeVisible();
    expect(commits.flat()).toEqual([]);
  });

  it.each([
    { route: path, late: false },
    { route: '/search', late: false },
    { route: '/write', late: false },
    { route: '/search', late: true },
    { route: '/write', late: true },
  ])('$route에서 첫 반영부터 목록과 회차를 새로 읽는다 (서버 지연 $late)', async ({ route, late }) => {
    const { me, serverOrg, first, move, listing, detail, record, commits } = await visit();
    if (route !== path) move(route);
    const delayed = Promise.withResolvers<unknown>();
    serverOrg.mockReturnValueOnce(delayed.promise);
    const response = late ? serverPage() : Promise.resolve(first);
    if (late) await waitFor(() => expect(serverOrg).toHaveBeenCalledTimes(2));

    const listRead = Promise.withResolvers<unknown>();
    const detailRead = Promise.withResolvers<unknown>();
    listing.mockReturnValue(listRead.promise);
    detail.mockReturnValue(detailRead.promise);
    changeLogin(me);
    record();
    await refreshMe();
    await waitFor(() => expect(mockRefresh).toHaveBeenCalledTimes(1));
    delayed.resolve({ data: managed });
    if (route !== path) move(path, await response);

    const assertCurrent = () => {
      expect(commits.length).toBeGreaterThan(0);
      expect(commits.flat()).toEqual([]);
      expect(screen.queryByText(memberSeries.title)).toBeNull();
      expect(screen.queryByText(episode.title)).toBeNull();
    };
    await screen.findByRole('heading', { name: org.name });
    assertCurrent();
    expect(await screen.findByRole('status', { name: '시리즈를 불러오는 중' })).toBeVisible();
    assertCurrent();
    expect(client.getQueryData(seriesKey)).toBeUndefined();
    expect(client.getQueryData(detailKey)).toBeUndefined();
    await act(async () => listRead.reject(failure));
    expect(await screen.findByText('시리즈를 불러오지 못했어요.')).toBeVisible();
    assertCurrent();

    listing.mockResolvedValue({ data: [{ ...shared, postCount: 1 }] });
    fireEvent.click(screen.getByRole('button', { name: '다시 시도' }));
    fireEvent.click(await tile());
    expect(await screen.findByRole('status', { name: '회차를 불러오는 중' })).toBeVisible();
    assertCurrent();
    await act(async () => detailRead.reject(failure));
    expect(await screen.findByText('회차를 불러오지 못했어요.')).toBeVisible();
    assertCurrent();
    expect(mockRefresh).toHaveBeenCalledTimes(1);
  });
});

it.each(['/search', '/write'])('같은 계정으로 %s에서 돌아오면 목록과 회차를 다시 요청하지 않는다', async (route) => {
  const { move, first, listing, detail } = await visit();
  move(route);
  await refreshMe();
  move(path, first);
  expect(screen.getByText(memberSeries.title)).toBeVisible();
  fireEvent.click(await tile());
  expect(screen.getByText(episode.title)).toBeVisible();
  expect(listing).toHaveBeenCalledTimes(1);
  expect(detail).toHaveBeenCalledTimes(1);
  expect(mockRefresh).not.toHaveBeenCalled();
});

describe.each([
  { reason: '500', error: failure },
  { reason: '네트워크 오류', error: new TypeError('연결 실패') },
])('내 정보 $reason', ({ error }) => {
  it.each(['계정 전환', '401'])(
    '%s 뒤 브라우저와 서버의 조회자가 다시 확인되지 않아도 이전 목록과 회차가 없다',
    async (event) => {
      const { me, move, listing, detail, serverMe, record, commits } = await visit();
      move('/search');
      if (event === '401') me.mockRejectedValue(new ApiError({ httpStatus: 401 }));
      else me.mockResolvedValue({ data: { id: 'second', name: '두리' } });
      await refreshMe();
      await waitFor(() => expect(mockRefresh).toHaveBeenCalledTimes(1));
      me.mockRejectedValue(error);
      serverMe.mockRejectedValue(error);
      await refreshMe();
      listing.mockResolvedValue({ data: [{ ...shared, postCount: 0 }] });
      detail.mockResolvedValue({ data: createSeriesDetail() });
      record();
      move(path, await serverPage());
      fireEvent.click(await tile());
      await refreshMe();
      expect(await screen.findByText('아직 담은 글이 없어요')).toBeVisible();
      expect(commits.flat()).toEqual([]);
      expect(mockRefresh).toHaveBeenCalledTimes(1);
    },
  );

  it.each([false, true])('첫 브라우저 조회 실패 뒤 목록과 펼친 회차가 안정된다 (서버 미확정 %s)', async (unknown) => {
    const { me, listing, detail } = await visit(error, unknown);
    const settle = async () => {
      for (let i = 0; i < 10; i++) await act(() => new Promise<void>((resolve) => setTimeout(resolve, 10)));
    };
    await settle();
    const series = screen.getByText(memberSeries.title);
    const link = screen.getByText(episode.title);
    const count = me.mock.calls.length;
    expect(count).toBeGreaterThan(0);
    await settle();
    expect(me).toHaveBeenCalledTimes(count);
    expect(series).toBeVisible();
    expect(link).toBeVisible();
    await refreshMe();
    await settle();
    const retried = me.mock.calls.length;
    expect(retried).toBeGreaterThan(count);
    await settle();
    expect(me).toHaveBeenCalledTimes(retried);
    expect(link).toBeVisible();
    me.mockResolvedValue({ data: viewer });
    fireEvent(window, new Event('offline'));
    fireEvent(window, new Event('online'));
    await waitFor(() => expect(client.getQueryData(getMeQueryKey())).toEqual({ data: viewer }));
    expect(screen.getByText(episode.title)).toBeVisible();
    expect(listing).toHaveBeenCalledTimes(1);
    expect(detail).toHaveBeenCalledTimes(1);
    expect(mockRefresh).not.toHaveBeenCalled();
  });
});
