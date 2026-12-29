import { expect, type Request, test } from '@playwright/test';

import { waitForAppReady } from './common/app-ready';
import { loginAsMember } from './common/member';
import { createUniqueName } from './common/unique-name';

test('로그인한 탭은 실시간 연결을 하나 열고, 화면을 옮겨도 그 연결이 살아 있다', async ({ context, page }) => {
  await loginAsMember(context, createUniqueName('김디비'));
  const isStream = (request: Request) => request.url().includes('/api/events/stream?');
  const openedStreams: Request[] = [];
  const endedStreams: Request[] = [];
  page.on('request', (request) => isStream(request) && openedStreams.push(request));
  // 서버가 끝내면 finished, 브라우저가 닫거나 끊기면 failed다.
  page.on('requestfinished', (request) => isStream(request) && endedStreams.push(request));
  page.on('requestfailed', (request) => isStream(request) && endedStreams.push(request));
  const streamResponse = page.waitForResponse((response) => isStream(response.request()));

  await page.goto('/');
  expect((await streamResponse).status()).toBe(200);
  await waitForAppReady(page);
  await page.getByRole('link', { name: '검색', exact: true }).filter({ visible: true }).first().click();
  await expect(page).toHaveURL(/\/search/);
  await waitForAppReady(page);

  expect(openedStreams).toHaveLength(1);
  expect(endedStreams).toHaveLength(0);
});
