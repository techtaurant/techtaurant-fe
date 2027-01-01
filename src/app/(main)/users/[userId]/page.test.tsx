/**
 * @jest-environment node
 */
import { hydrate, QueryClient } from '@tanstack/react-query';
import { notFound } from 'next/navigation';

import Page, { generateMetadata } from '@/app/(main)/users/[userId]/page';
import { getPostListQueryKey } from '@/entities/post-list';
import { getUserProfileQueryKey } from '@/entities/user';
import { createUserProfile } from '@/entities/user/testing/create-user-profile';
import { getSearchCategoriesApiQueryKey } from '@/shared/api/generated';
import { UserDetailView } from '@/views/user-detail';

const USER_ID = '11111111-1111-4111-8111-111111111111';
const PROFILE_API_PATH = `/open-api/users/${USER_ID}`;

// 실제 notFound처럼 오류를 던져 렌더링을 멈춘다.
jest.mock('next/navigation', () => ({
  redirect: (href: string) => {
    throw new Error(`임시 이동 ${href}`);
  },
  notFound: jest.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
}));
jest.mock('next/headers', () => ({ cookies: async () => 'accessToken=expired' }));
jest.mock('@/views/user-detail', () => ({
  ...jest.requireActual('@/views/user-detail/lib/get-category-id-redirect-path'),
  buildUserDetailMetadata: () => ({}),
  UserDetailView: () => null,
}));

describe('/users/[userId] 페이지', () => {
  const fetchMock = jest.spyOn(global, 'fetch');
  const props = { params: Promise.resolve({ userId: USER_ID }) };

  const getRequestedPaths = () => fetchMock.mock.calls.map(([input]) => new URL(String(input)).pathname);

  const getPostRequests = () =>
    fetchMock.mock.calls
      .map(([input]) => new URL(String(input)))
      .filter(({ pathname }) => pathname.endsWith('/posts'))
      .map(({ pathname, search }) => pathname + search);

  // 프로필 API에만 이 응답을 준다. 다른 API를 불러서는 이 응답을 받을 수 없다.
  const respondToProfile = (httpStatus: number, body: object) => {
    fetchMock.mockImplementation(async (input) =>
      new URL(String(input)).pathname === PROFILE_API_PATH
        ? Response.json(body, { status: httpStatus })
        : Response.json({ status: 200, data: null, message: '' }),
    );
  };

  beforeEach(() => {
    jest.mocked(notFound).mockClear();
    fetchMock.mockReset();
  });

  afterAll(() => {
    fetchMock.mockRestore();
  });

  it('로그인이 만료된 사람에게 브라우저가 프로필을 다시 읽도록 프로필 없이 사용자 화면을 보낸다', async () => {
    respondToProfile(401, { status: 3003, data: null, message: 'Access Token이 만료되었습니다' });

    const { state, children: view } = (await Page(props)).props;

    const browserQueryClient = new QueryClient();
    hydrate(browserQueryClient, state);
    expect(getRequestedPaths()).toContain(PROFILE_API_PATH);
    expect(view).toEqual(<UserDetailView userId={USER_ID} />);
    expect(browserQueryClient.getQueryState(getUserProfileQueryKey(USER_ID))).toBeUndefined();
    expect(notFound).not.toHaveBeenCalled();
  });

  it('없는 사용자라는 응답(404)을 받으면 없는 화면으로 보낸다', async () => {
    respondToProfile(404, { status: 4001, data: null, message: '' });

    await expect(Page(props)).rejects.toThrow('NEXT_NOT_FOUND');

    expect(getRequestedPaths()).toContain(PROFILE_API_PATH);
    expect(notFound).toHaveBeenCalledTimes(1);
  });

  it.each([200, 500])('옛 주소는 쿠키 없이 분류를 읽고 임시 이동한다 (응답 %i)', async (status) => {
    fetchMock.mockImplementation(async () =>
      Response.json({ data: [{ id: 'db', path: 'java / spring' }] }, { status }),
    );
    const path = status === 200 ? '?tab=posts&category=java%20%2F%20spring' : '';
    await expect(Page({ ...props, searchParams: Promise.resolve({ categoryId: 'db' }) })).rejects.toThrow(
      `임시 이동 /users/${USER_ID}${path}`,
    );
    expect(getRequestedPaths()).toEqual([`${PROFILE_API_PATH}/categories`]);
    expect(new Headers(fetchMock.mock.calls[0][1]?.headers).has('Cookie')).toBe(false);
  });

  it.each([{}, { category: 'java ' }])(
    '개인 글이 있으면 쿠키를 보내 카테고리를 미리 읽는다 (%j)',
    async (searchParams) => {
      respondToProfile(200, { data: createUserProfile({ personalPostCount: 2 }) });
      const { state } = (await Page({ ...props, searchParams: Promise.resolve(searchParams) })).props;
      const browser = new QueryClient();
      hydrate(browser, state);
      const requests = fetchMock.mock.calls.filter(([url]) =>
        String(url).endsWith(`${PROFILE_API_PATH}/categories?path=`),
      );
      expect(requests).toHaveLength(1);
      const init = requests[0][1];
      expect(init?.cache).toBe('no-store');
      expect(new Headers(init?.headers).get('Cookie')).toBe('accessToken=expired');
      expect(browser.getQueryData(getSearchCategoriesApiQueryKey(USER_ID, { path: '' }))).toBeDefined();
      if ('category' in searchParams) expect(getPostRequests()).toEqual([]);
    },
  );

  it.each([
    { postCounts: { personalPostCount: 1, organizationPostCount: 1 }, publishTarget: 'PERSONAL' },
    { postCounts: { organizationPostCount: 1 }, publishTarget: 'ORGANIZATION' },
  ])('브라우저가 처음 보일 글($publishTarget)의 첫 쪽만 미리 읽어 보낸다', async ({ postCounts, publishTarget }) => {
    respondToProfile(200, { status: 200, data: createUserProfile(postCounts), message: '' });

    const { state } = (await Page(props)).props;

    const browserQueryClient = new QueryClient();
    hydrate(browserQueryClient, state);
    expect(getPostRequests()).toEqual([`${PROFILE_API_PATH}/posts?publishTarget=${publishTarget}`]);
    if (publishTarget === 'ORGANIZATION') expect(getRequestedPaths()).not.toContain(`${PROFILE_API_PATH}/categories`);
    const postListQueryKey = [...getPostListQueryKey(), 'user', USER_ID, { publishTarget }];
    expect(browserQueryClient.getQueryData(postListQueryKey)).toBeDefined();
  });

  it.each([
    { situation: '글이 없으면', profile: {}, searchParams: {} },
    { situation: '차단한 사람이면', profile: { isBanned: true, personalPostCount: 1 }, searchParams: {} },
    { situation: '카테고리를 골랐으면', profile: { personalPostCount: 1 }, searchParams: { category: 'java' } },
  ])('$situation 글을 미리 읽지 않는다', async ({ profile, searchParams }) => {
    respondToProfile(200, { status: 200, data: createUserProfile(profile), message: '' });

    await Page({ ...props, searchParams: Promise.resolve(searchParams) });

    expect(getRequestedPaths()).toContain(PROFILE_API_PATH);
    expect(getPostRequests()).toEqual([]);
  });

  it.each([
    ['화면', Page],
    ['검색 정보', generateMetadata],
  ])('주소의 아이디가 UUID가 아니면 %s에서 API를 부르지 않고 없는 화면으로 보낸다', async (_, load) => {
    fetchMock.mockImplementation(async () => Response.json({ status: 400, data: null, message: '' }, { status: 400 }));

    await expect(load({ params: Promise.resolve({ userId: 'nobody' }) })).rejects.toThrow('NEXT_NOT_FOUND');

    expect(fetchMock).not.toHaveBeenCalled();
  });
});
