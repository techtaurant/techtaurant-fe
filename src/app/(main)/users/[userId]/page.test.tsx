/**
 * @jest-environment node
 */
import { notFound } from 'next/navigation';

import Page, { generateMetadata } from '@/app/(main)/users/[userId]/page';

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
  const props = { params: Promise.resolve({ userId: '11111111-1111-4111-8111-111111111111' }) };

  beforeEach(() => {
    jest.mocked(notFound).mockClear();
    fetchMock.mockReset();
  });

  afterAll(() => {
    fetchMock.mockRestore();
  });

  it('로그인이 만료된 사람에게 오류 화면이나 없는 화면 대신 사용자 화면을 보낸다', async () => {
    const expiredTokenBody = { status: 3003, data: null, message: 'Access Token이 만료되었습니다' };
    fetchMock.mockImplementation(async () => Response.json(expiredTokenBody, { status: 401 }));

    await expect(Page(props)).resolves.toBeDefined();

    expect(notFound).not.toHaveBeenCalled();
  });

  it('없는 사용자라는 응답(404)을 받으면 없는 화면으로 보낸다', async () => {
    fetchMock.mockImplementation(async () => Response.json({ status: 4001, data: null, message: '' }, { status: 404 }));

    await expect(Page(props)).rejects.toThrow('NEXT_NOT_FOUND');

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
