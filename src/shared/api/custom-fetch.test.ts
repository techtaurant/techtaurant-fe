import { customFetch } from '@/shared/api/custom-fetch';

type ResponseParams = { status?: number; contentType?: string; bodyText?: string };

const createResponse = ({ status = 200, contentType = 'application/json', bodyText = '{}' }: ResponseParams = {}) => {
  const response = {
    ok: status < 400,
    status,
    headers: new Headers({ 'content-type': contentType }),
    json: async () => JSON.parse(bodyText),
    text: async () => bodyText,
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
    fetchMock.mockReset().mockResolvedValue(createResponse());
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

describe('실패한 API 요청의 오류', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('서버가 알려 준 실패 이유를 HTTP 상태, 업무 코드, 문구로 전한다', async () => {
    const conflictMessage = '이미 대기 중인 조직 가입 요청이 있습니다';
    const bodyText = JSON.stringify({ status: 9012, data: null, message: conflictMessage });
    global.fetch = jest.fn().mockResolvedValue(createResponse({ status: 409, bodyText }));

    await expect(customFetch('/api/organizations/organization-id/join-requests')).rejects.toMatchObject({
      httpStatus: 409,
      customStatusCode: 9012,
      message: conflictMessage,
    });
  });

  it.each([
    { bodyName: 'JSON이 아니면', status: 502, contentType: 'text/html', bodyText: '<h1>Bad Gateway</h1>' },
    { bodyName: '비어 있으면', status: 500, contentType: 'application/json', bodyText: '' },
  ])('본문이 $bodyName 업무 코드 없이 HTTP 상태만 전한다', async ({ status, contentType, bodyText }) => {
    global.fetch = jest.fn().mockResolvedValue(createResponse({ status, contentType, bodyText }));

    const error = await customFetch('/api/notifications').catch((reason: unknown) => reason);

    expect(error).toMatchObject({ httpStatus: status, message: `API Error: ${status}` });
    expect(error).not.toHaveProperty('customStatusCode', expect.anything());
  });
});
