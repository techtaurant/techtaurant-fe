import { type BrowserContext, expect, test } from '@playwright/test';

import { requestApi } from './common/api';

// 막지 못했을 때도 바깥으로 요청이 나가지 않도록, 보낼 주소만 적어 두는 가짜 브라우저를 쓴다.
function createRecordingContext() {
  const requestedUrls: string[] = [];
  const context = {
    request: {
      fetch: async (url: string) => {
        requestedUrls.push(url);
        return { ok: () => true, json: async () => ({ data: null }) };
      },
    },
  } as unknown as BrowserContext;
  return { context, requestedUrls };
}

async function readRejectionMessage(request: Promise<unknown>): Promise<string> {
  try {
    await request;
    return '';
  } catch (error) {
    return String(error);
  }
}

test.describe('테스트 데이터를 만들 BE 주소', { tag: '@no-api' }, () => {
  const originalApiUrl = process.env.API_URL;

  test.afterEach(() => {
    if (originalApiUrl === undefined) {
      delete process.env.API_URL;
    } else {
      process.env.API_URL = originalApiUrl;
    }
  });

  for (const apiUrl of ['http://localhost:8080', 'http://localhost:18080', 'http://test-bz-1234.localhost:20001']) {
    test(`${apiUrl}에는 요청을 보낸다`, async () => {
      process.env.API_URL = apiUrl;
      const { context, requestedUrls } = createRecordingContext();

      await requestApi(context, 'GET', '/api/users/me');

      expect(requestedUrls).toEqual([`${apiUrl}/api/users/me`]);
    });
  }

  for (const [apiUrl, blockedHost] of [
    ['https://dev-api.example.com', 'dev-api.example.com'],
    ['http://localhost.example.com:8080', 'localhost.example.com'],
    ['http://localhost@example.com', 'example.com'],
    ['http://notlocalhost:8080', 'notlocalhost'],
    ['http://127.0.0.1:8080', '127.0.0.1'],
  ]) {
    test(`${apiUrl}에는 요청을 보내지 않고 호스트와 이유를 알려 준다`, async () => {
      process.env.API_URL = apiUrl;
      const { context, requestedUrls } = createRecordingContext();

      const message = await readRejectionMessage(requestApi(context, 'POST', '/api/posts', { title: '글' }));

      expect(requestedUrls).toEqual([]);
      expect(message).toContain(`API_URL의 호스트가 localhost나 <이름>.localhost가 아닙니다: ${blockedHost}.`);
      expect(message).toContain('다른 서버에 테스트 데이터를 만들지 않도록 멈춥니다.');
    });
  }

  for (const apiUrl of ['localhost:8080', '주소가 아닌 값']) {
    test(`주소로 읽을 수 없는 "${apiUrl}"에는 요청을 보내지 않는다`, async () => {
      process.env.API_URL = apiUrl;
      const { context, requestedUrls } = createRecordingContext();

      const message = await readRejectionMessage(requestApi(context, 'GET', '/api/users/me'));

      expect(requestedUrls).toEqual([]);
      expect(message).toContain('API_URL을 주소로 읽을 수 없습니다. 예: http://localhost:8080');
    });
  }

  test('막을 때 주소에 함께 적힌 계정 정보는 알려 주지 않는다', async () => {
    process.env.API_URL = 'https://member:url-secret@dev-api.example.com';
    const { context, requestedUrls } = createRecordingContext();

    const message = await readRejectionMessage(requestApi(context, 'POST', '/api/posts', { title: '글' }));

    expect(requestedUrls).toEqual([]);
    expect(message).toContain('dev-api.example.com');
    expect(message).not.toContain('secret');
  });
});
