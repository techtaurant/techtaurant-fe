import { customFetch } from '@/shared/api/custom-fetch';

const createJsonResponse = () => {
  const response = {
    ok: true,
    status: 200,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({}),
    clone: () => response,
  };

  return response as unknown as Response;
};

const clearLocaleCookie = () => {
  document.cookie = 'locale=; path=/; max-age=0';
};

describe('브라우저에서 보내는 API 요청의 언어', () => {
  const originalFetch = global.fetch;
  const fetchMock = jest.fn<Promise<Response>, Parameters<typeof fetch>>();

  const getRequestedLanguage = () => {
    const [, requestInit] = fetchMock.mock.calls[0];
    return new Headers(requestInit?.headers).get('Accept-Language');
  };

  beforeEach(() => {
    clearLocaleCookie();
    fetchMock.mockReset().mockResolvedValue(createJsonResponse());
    global.fetch = fetchMock;
  });

  afterEach(() => {
    clearLocaleCookie();
    global.fetch = originalFetch;
  });

  it('언어를 고른 적이 없는 사람은 한국어로 응답을 요청한다', async () => {
    await customFetch('/api/notifications');

    expect(getRequestedLanguage()).toBe('ko');
  });

  it('English를 고른 사람은 영어로 응답을 요청한다', async () => {
    document.cookie = 'locale=en; path=/';

    await customFetch('/api/notifications');

    expect(getRequestedLanguage()).toBe('en');
  });
});
