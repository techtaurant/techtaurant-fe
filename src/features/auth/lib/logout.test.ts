import { requestLogout } from '@/features/auth/lib/logout';

describe('requestLogout', () => {
  const originalFetch = global.fetch;
  const fetchMock = jest.fn<Promise<Response>, Parameters<typeof fetch>>();

  beforeEach(() => {
    global.fetch = fetchMock.mockResolvedValue({ ok: true, status: 204 } as Response);
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  // 생성 코드의 logoutApi와 logout1Api는 스펙에 나온 순서로 번호가 붙어, BE가 바뀌면 주소가 서로 뒤바뀔 수 있다.
  it('이 기기의 세션까지 지우는 주소로 로그아웃을 한 번 요청한다', async () => {
    await requestLogout();

    const requests = fetchMock.mock.calls.map(([url, init]) => [init?.method, new URL(String(url)).pathname]);
    expect(requests).toEqual([['POST', '/open-api/auth/logout']]);
  });
});
