import type { BrowserContext } from '@playwright/test';

// 파일을 가져올 때 읽으면 BE 없이 도는 테스트까지 실패하므로, 도우미를 부를 때 읽는다.
export function readRequiredEnvironmentVariable(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`환경 변수가 없습니다: ${name}. 넣는 값은 README의 「E2E」에 있습니다.`);
  }
  return value;
}

// 테스트가 만든 데이터는 지울 방법이 없으므로, 이 컴퓨터와 샌드박스의 BE에만 요청한다.
function assertLocalApiUrl(apiUrl: string): void {
  const hostname = URL.canParse(apiUrl) ? new URL(apiUrl).hostname : '';
  if (!hostname) {
    throw new Error('API_URL을 주소로 읽을 수 없습니다. 예: http://localhost:8080');
  }
  if (hostname !== 'localhost' && !hostname.endsWith('.localhost')) {
    throw new Error(
      `API_URL의 호스트가 localhost나 <이름>.localhost가 아닙니다: ${hostname}. 다른 서버에 테스트 데이터를 만들지 않도록 멈춥니다.`,
    );
  }
}

// 브라우저의 쿠키로 BE를 부르고 응답의 data를 돌려준다.
export async function requestApi<Data>(
  context: BrowserContext,
  method: 'GET' | 'POST' | 'DELETE',
  apiPath: string,
  body?: object,
): Promise<Data> {
  const apiUrl = readRequiredEnvironmentVariable('API_URL');
  assertLocalApiUrl(apiUrl);
  const response = await context.request.fetch(`${apiUrl}${apiPath}`, { method, data: body, maxRedirects: 0 });
  if (!response.ok()) {
    throw new Error(`${method} ${apiPath} 응답 상태 ${response.status()}: ${await response.text()}`);
  }

  // 지운 응답(204)에는 본문이 없다.
  if (method === 'DELETE') return undefined as Data;

  const { data } = await response.json();
  return data;
}
