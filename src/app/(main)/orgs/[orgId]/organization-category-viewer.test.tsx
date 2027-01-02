import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { usePathname } from 'next/navigation';
import { Profiler, type ReactNode } from 'react';

import Page from '@/app/(main)/orgs/[orgId]/page';
import WritePage from '@/app/write/page';
import { createCategory } from '@/entities/category/testing/create-category';
import { createOrganization } from '@/entities/organization/testing/create-organization';
import { createPostListItem } from '@/entities/post-list/testing/create-post-list-item';
import { getMeQueryKey } from '@/entities/user';
import { ApiError } from '@/shared/api/api-error';
import { customFetch } from '@/shared/api/custom-fetch';
import {
  getGetOrganizationPostsApiInfiniteQueryKey,
  getSearchOrganizationCategoriesApiQueryKey,
} from '@/shared/api/generated';
import { getQueryClient, ReactQueryProvider } from '@/shared/api/react-query-provider';
import { stubViewportWidth } from '@/shared/lib/stub-viewport-width';
import { ModalProvider } from '@/shared/ui/modal';
import { TooltipProvider } from '@/shared/ui/tooltip';
import { AppShell } from '@/widgets/app-shell';

// 옆 목록의 스크롤 상자가 부르지만 jsdom에는 없는 기능이다.
Element.prototype.getAnimations ??= () => [];

const mockRefresh = jest.fn();
jest.mock('next/headers', () => ({ cookies: async () => 'session=first' }));
jest.mock('next/navigation', () => ({
  usePathname: jest.fn(),
  useSearchParams: () => new URLSearchParams('tab=posts&category=java'),
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), refresh: mockRefresh }),
}));
jest.mock('@/shared/api/custom-fetch', () => ({ customFetch: jest.fn() }));

const client = getQueryClient();
const org = createOrganization({ postCount: 1 });
const managed = createOrganization({ viewerRole: 'ADMIN', postCount: 2 });
const path = `/orgs/${org.id}`;
const viewer = { id: 'first', name: '하나' };
const category = createCategory({ postCount: 2 });
const article = createPostListItem({ title: '첫 번째 원고', status: 'PRIVATE' });
const categoryKey = getSearchOrganizationCategoriesApiQueryKey(org.id);
const postsKey = getGetOrganizationPostsApiInfiniteQueryKey(org.id, { categoryId: category.id });
const serverPage = () =>
  Page({
    params: Promise.resolve({ orgId: org.id }),
    searchParams: Promise.resolve({ tab: 'posts', category: 'java' }),
  });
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
  const serverCategories = jest.fn().mockResolvedValue({ data: [category] });
  const categories = jest.fn().mockResolvedValue({ data: [category] });
  const posts = jest.fn().mockResolvedValue({ data: { content: [article], nextCursor: null } });
  jest.mocked(customFetch).mockImplementation(async (url, options) => {
    const { pathname, searchParams } = new URL(url);
    if (pathname === '/api/users/me') return options?.cookieHeader ? serverMe() : me();
    if (pathname === `/open-api/organizations/${org.id}`) return options?.cookieHeader ? serverOrg() : { data: org };
    if (pathname === `/open-api/organizations/${org.id}/categories`)
      return options?.cookieHeader ? serverCategories() : categories();
    if (pathname === `/open-api/organizations/${org.id}/posts`) return posts(searchParams.get('categoryId'));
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
    commits.push([article.title, '비공개', '조직 수정'].filter((text) => screen.queryAllByText(text).length));
  };
  const shell = (route: string, body?: ReactNode) => {
    jest.mocked(usePathname).mockReturnValue(route);
    if (route === '/write') return <WritePage />;
    return (
      <AppShell>
        <Profiler id="카테고리" onRender={observe}>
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
  expect(await screen.findByText(article.title)).toBeVisible();
  expect(screen.getByText('비공개')).toBeVisible();
  expect(serverCategories).toHaveBeenCalledTimes(1);
  expect(categories).not.toHaveBeenCalled();
  expect(posts.mock.calls).toEqual([[category.id]]);
  await waitFor(() => expect(client.getQueryState(getMeQueryKey())?.status).toBe(firstError ? 'error' : 'success'));

  return {
    me,
    serverMe,
    serverCategories,
    categories,
    posts,
    commits,
    first,
    move: (route: string, body?: ReactNode) => rerender(shell(route, body)),
    record: () => {
      recording = true;
    },
  };
}

const failure = new ApiError({ httpStatus: 500 });

describe.each(['계정 전환', '로그아웃', '401'])('%s 뒤 카테고리와 글', (change) => {
  it.each([
    { route: path, late: false },
    { route: '/search', late: false },
    { route: '/write', late: false },
    { route: '/search', late: true },
    { route: '/write', late: true },
  ])('$route에서 첫 반영부터 다시 읽는다 (서버 지연 $late)', async ({ route, late }) => {
    const { me, serverCategories, first, move, categories, posts, record, commits } = await visit();
    if (route !== path) move(route);
    const delayed = Promise.withResolvers<unknown>();
    serverCategories.mockReturnValueOnce(delayed.promise);
    const response = late ? serverPage() : Promise.resolve(first);
    if (late) await waitFor(() => expect(serverCategories).toHaveBeenCalledTimes(2));

    const listing = Promise.withResolvers<unknown>();
    const filtered = Promise.withResolvers<unknown>();
    categories.mockReturnValue(listing.promise);
    posts.mockReturnValue(filtered.promise);
    if (change === '401') me.mockRejectedValue(new ApiError({ httpStatus: 401 }));
    else me.mockResolvedValue({ data: change === '로그아웃' ? null : { id: 'second', name: '두리' } });
    record();
    await refreshMe();
    await waitFor(() => expect(mockRefresh).toHaveBeenCalledTimes(1));
    delayed.resolve({ data: [category] });
    if (route !== path) move(path, await response);

    const waiting = () => screen.findByRole('status', { name: '글을 불러오는 중' });
    const error = () => screen.findByText('글을 불러오지 못했어요.');
    expect(await waiting()).toBeVisible();
    expect(client.getQueryData(categoryKey)).toBeUndefined();
    expect(client.getQueryData(postsKey)).toBeUndefined();
    expect(commits.flat()).toEqual([]);
    await act(async () => listing.reject(failure));
    expect(await error()).toBeVisible();
    expect(commits.flat()).toEqual([]);

    categories.mockResolvedValue({ data: [{ ...category, postCount: 1 }] });
    fireEvent.click(screen.getByRole('button', { name: '다시 시도' }));
    await waitFor(() => expect(client.getQueryData(categoryKey)).toEqual({ data: [{ ...category, postCount: 1 }] }));
    expect(await waiting()).toBeVisible();
    await waitFor(() => expect(posts.mock.calls.length).toBeGreaterThan(1));
    expect(posts.mock.calls.every(([id]) => id === category.id)).toBe(true);
    await act(async () => filtered.reject(failure));
    expect(await error()).toBeVisible();
    expect(commits.length).toBeGreaterThan(0);
    expect(commits.flat()).toEqual([]);
    expect(mockRefresh).toHaveBeenCalledTimes(1);
  });
});

it.each(['/search', '/write'])('같은 계정으로 %s에서 돌아오면 카테고리와 글을 다시 요청하지 않는다', async (route) => {
  const { move, first, categories, posts } = await visit();
  move(route);
  await refreshMe();
  move(path, first);
  expect(screen.getByText(article.title)).toBeVisible();
  expect(categories).not.toHaveBeenCalled();
  expect(posts).toHaveBeenCalledTimes(1);
  expect(mockRefresh).not.toHaveBeenCalled();
});

describe.each([
  { reason: '500', error: failure },
  { reason: '네트워크 오류', error: new TypeError('연결 실패') },
])('내 정보 $reason', ({ error }) => {
  it.each(['계정 전환', '401'])(
    '%s 뒤 브라우저와 서버의 조회자가 다시 확인되지 않아도 이전 카테고리와 글이 없다',
    async (event) => {
      const { me, move, categories, posts, serverMe, record, commits } = await visit();
      move('/search');
      if (event === '401') me.mockRejectedValue(new ApiError({ httpStatus: 401 }));
      else me.mockResolvedValue({ data: { id: 'second', name: '두리' } });
      await refreshMe();
      await waitFor(() => expect(mockRefresh).toHaveBeenCalledTimes(1));
      me.mockRejectedValue(error);
      serverMe.mockRejectedValue(error);
      await refreshMe();
      categories.mockResolvedValue({ data: [] });
      record();
      move(path, await serverPage());
      await waitFor(() => expect(categories).toHaveBeenCalled());
      await refreshMe();
      expect(await screen.findByText('고른 카테고리에 맞는 글이 없어요')).toBeVisible();
      expect(commits.flat()).toEqual([]);
      expect(posts).toHaveBeenCalledTimes(1);
      expect(mockRefresh).toHaveBeenCalledTimes(1);
    },
  );

  it.each([false, true])('첫 브라우저 조회 실패 뒤 카테고리와 글이 안정된다 (서버 미확정 %s)', async (unknown) => {
    const { me, categories, posts } = await visit(error, unknown);
    const settle = async () => {
      for (let i = 0; i < 10; i++) await act(() => new Promise<void>((resolve) => setTimeout(resolve, 10)));
    };
    await settle();
    const button = screen.getByRole('button', { name: '카테고리 보기' });
    const link = screen.getByText(article.title);
    const count = me.mock.calls.length;
    expect(count).toBeGreaterThan(0);
    await settle();
    expect(me).toHaveBeenCalledTimes(count);
    expect(button).toBeVisible();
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
    expect(screen.getByText(article.title)).toBeVisible();
    expect(categories).not.toHaveBeenCalled();
    expect(posts).toHaveBeenCalledTimes(1);
    expect(mockRefresh).not.toHaveBeenCalled();
  });
});
