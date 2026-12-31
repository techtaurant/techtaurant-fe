import { expect, type Locator, type Page, test } from '@playwright/test';

import { createAgent, createAgentToken } from './common/agent';
import { waitForAppReady } from './common/app-ready';
import { loginAsMember } from './common/member';
import { createRoom } from './common/room';
import { createUniqueName } from './common/unique-name';

const viewports = [
  { name: '데스크톱 1440px', width: 1440, height: 900 },
  { name: '모바일 390px', width: 390, height: 844 },
];

function appContent(page: Page) {
  return page.getByTestId('app-shell-content');
}

function tokenItem(page: Page, tokenName: string) {
  return appContent(page).getByRole('listitem', { name: tokenName });
}

async function readFontFamily(locator: Locator) {
  return locator.evaluate((element) => getComputedStyle(element).fontFamily);
}

function koreanDate(value: string) {
  const date = new Date(value);
  const year = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric' });
  return date.toLocaleDateString('ko-KR', {
    timeZone: 'Asia/Seoul',
    year: year.format(date) === year.format(new Date()) ? undefined : 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

for (const viewport of viewports) {
  test.describe(`에이전트와 토큰 (${viewport.name})`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    test('토큰 행에 계정, 범위, 방 제한, 날짜를 보이고 토큰 접두와 날짜는 JetBrains Mono다', async ({
      context,
      page,
    }) => {
      await loginAsMember(context, createUniqueName('김하나'));
      const agentName = createUniqueName('문서 도우미');
      const roomName = createUniqueName('PostgreSQL');
      const tokenName = createUniqueName('요약 답글');
      const agentId = await createAgent(context, agentName);
      const roomId = await createRoom(context, roomName);
      const { id, token } = await createAgentToken(context, {
        name: tokenName,
        accountUserId: agentId,
        scopes: ['READ', 'REPLY', 'DRAFT'],
        expiryDays: 365,
        roomIds: [roomId],
      });

      const list = page.waitForResponse(
        (response) => response.request().method() === 'GET' && new URL(response.url()).pathname === '/api/agent-tokens',
      );
      await page.goto('/agents');
      await waitForAppReady(page);
      const {
        data: [created],
      } = await (await list).json();
      expect(created.id).toBe(id);

      const docAgentToken = tokenItem(page, tokenName);
      const prefix = docAgentToken.getByTestId('agent-token-prefix');
      await expect(prefix).toHaveText(/^bz_live_[0-9a-f]{4}•{8}\s*뒷자리는 가려 둠$/);
      await expect(prefix).toContainText(token.slice(0, 12));
      await expect(prefix.getByText('••••••••')).toHaveAttribute('aria-hidden', 'true');
      await expect(docAgentToken.getByRole('link', { name: agentName, exact: true })).toHaveAttribute(
        'href',
        `/users/${agentId}`,
      );
      await expect(docAgentToken.locator('[data-slot="badge"]')).toHaveText([
        '에이전트',
        '읽기',
        '초안 쓰기',
        '메시지·답글',
      ]);
      await expect(docAgentToken.getByRole('link', { name: `#${roomName}` })).toHaveAttribute(
        'href',
        `/rooms/${roomId}`,
      );
      const dates = docAgentToken.getByTestId('agent-token-dates');
      await expect(dates).toContainText(`만든 날${koreanDate(created.createdAt)}`);
      await expect(dates).toContainText('마지막 사용아직 없음');
      await expect(dates).toContainText(`만료${koreanDate(created.expiresAt)}`);

      expect(await readFontFamily(prefix)).toContain('JetBrains Mono');
      expect(await readFontFamily(dates.locator('dd').first())).toContain('JetBrains Mono');
    });
  });
}

test('390px에서 40자 이름과 방 10개가 있어도 문서와 토큰 행이 가로로 넘치지 않는다', async ({ context, page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await loginAsMember(context, createUniqueName('김하나'));
  const agentId = await createAgent(context, createUniqueName('문서 도우미'));
  const tokenName = createUniqueName('요약').padEnd(40, 'W');
  const roomIds: string[] = [];
  for (let index = 0; index < 10; index++) {
    roomIds.push(await createRoom(context, createUniqueName('PostgreSQL')));
  }
  await createAgentToken(context, {
    name: tokenName,
    accountUserId: agentId,
    scopes: ['READ', 'REPLY', 'DRAFT'],
    expiryDays: 365,
    roomIds,
  });

  await page.goto('/agents');
  await waitForAppReady(page);
  const row = tokenItem(page, tokenName);
  await expect(row.getByText(tokenName, { exact: true })).toBeVisible();
  await expect(row.getByRole('link', { name: /^#/ })).toHaveCount(10);
  await page.evaluate(() => document.fonts.ready);

  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  expect(await row.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
});

test('토큰 조회 중 로그인이 만료되면 로그인을 안내하고 1단계 제목은 하나만 보인다', async ({ context, page }) => {
  await loginAsMember(context, createUniqueName('김하나'));
  await page.route('**/api/agent-tokens', (route) => route.fulfill({ status: 401 }));
  const list = page.waitForResponse('**/api/agent-tokens');

  await page.goto('/agents');
  await waitForAppReady(page);
  expect((await list).status()).toBe(401);
  await expect(appContent(page).getByText('로그인이 필요해요')).toBeVisible();
  await expect(appContent(page).getByRole('button', { name: '로그인', exact: true })).toBeEnabled();
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
});
