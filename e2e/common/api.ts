import type { BrowserContext } from '@playwright/test';

// 파일을 가져올 때 읽으면 BE 없이 도는 테스트까지 실패하므로, 도우미를 부를 때 읽는다.
export function readRequiredEnvironmentVariable(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`환경 변수가 없습니다: ${name}. 넣는 값은 README의 「E2E」에 있습니다.`);
  }
  return value;
}

// 브라우저의 쿠키로 BE를 부르고 응답의 data를 돌려준다.
export async function requestApi<Data>(
  context: BrowserContext,
  method: 'GET' | 'POST',
  apiPath: string,
  body?: object,
): Promise<Data> {
  const apiUrl = readRequiredEnvironmentVariable('API_URL');
  const response = await context.request.fetch(`${apiUrl}${apiPath}`, { method, data: body });
  if (!response.ok()) {
    throw new Error(`${method} ${apiPath} 응답 상태 ${response.status()}: ${await response.text()}`);
  }

  const { data } = await response.json();
  return data;
}
