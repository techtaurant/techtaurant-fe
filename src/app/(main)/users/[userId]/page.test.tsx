/**
 * @jest-environment node
 */
import { hydrate, QueryClient } from '@tanstack/react-query';
import { notFound } from 'next/navigation';

import Page, { generateMetadata } from '@/app/(main)/users/[userId]/page';
import { getUserProfileQueryKey } from '@/entities/user';
import { UserDetailView } from '@/views/user-detail';

const USER_ID = '11111111-1111-4111-8111-111111111111';
const PROFILE_API_PATH = `/open-api/users/${USER_ID}`;

// 실제 notFound처럼 오류를 던져 렌더링을 멈춘다.
jest.mock('next/navigation', () => ({
  notFound: jest.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
}));
jest.mock('next/headers', () => ({ cookies: async () => 'accessToken=expired' }));
jest.mock('@/views/user-detail', () => ({ buildUserDetailMetadata: () => ({}), UserDetailView: () => null }));

describe('/users/[userId] 페이지', () => {
  const fetchMock = jest.spyOn(global, 'fetch');
  const props = { params: Promise.resolve({ userId: USER_ID }) };

  const getRequestedPaths = () => fetchMock.mock.calls.map(([input]) => new URL(String(input)).pathname);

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

  it.each([
    ['화면', Page],
    ['검색 정보', generateMetadata],
  ])('주소의 아이디가 UUID가 아니면 %s에서 API를 부르지 않고 없는 화면으로 보낸다', async (_, load) => {
    fetchMock.mockImplementation(async () => Response.json({ status: 400, data: null, message: '' }, { status: 400 }));

    await expect(load({ params: Promise.resolve({ userId: 'nobody' }) })).rejects.toThrow('NEXT_NOT_FOUND');

    expect(fetchMock).not.toHaveBeenCalled();
  });
});
