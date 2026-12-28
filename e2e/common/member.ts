import type { BrowserContext } from '@playwright/test';

import { readRequiredEnvironmentVariable, requestApi } from './api';

// 처음 보는 이름이면 회원을 만들고, 이미 있는 이름이면 그 회원으로 로그인한다.
export async function loginAsMember(context: BrowserContext, name: string): Promise<void> {
  const password = readRequiredEnvironmentVariable('DEV_TEST_LOGIN_PASSWORD');
  await requestApi(context, 'POST', '/open-api/dev/auth/login', { identifier: name, password });
}

export async function getMyUserId(context: BrowserContext): Promise<string> {
  const me = await requestApi<{ id: string }>(context, 'GET', '/api/users/me');
  return me.id;
}
