import { expect, type Locator, type Page, test } from '@playwright/test';

import { createAgent, createAgentToken } from './common/agent';
import { readRequiredEnvironmentVariable } from './common/api';
import { waitForAppReady } from './common/app-ready';
import { getMyUserId, loginAsMember } from './common/member';
import { createRoom } from './common/room';
import { createUniqueName } from './common/unique-name';

const viewports = [
  { name: '데스크톱 1440px', width: 1440, height: 900 },
  { name: '모바일 390px', width: 390, height: 844 },
];

const REVOKE_TOAST_TEXT = '토큰을 폐기했어요. 이 토큰으로 오는 요청은 이제 거절돼요';
const BRAND_GREEN = 'rgb(30, 215, 96)';
const COPY_CONFIG_TOAST_TEXT = '설정 JSON을 복사했어요';
const MCP_TOOL_NAMES = [
  'find_link',
  'list_rooms',
  'read_post',
  'create_draft',
  'post_message',
  'reply',
  'publish_post',
];
const MCP_TOOL_SCOPE_LABELS = ['읽기', '읽기', '읽기', '초안 쓰기', '메시지·답글', '메시지·답글', '바로 발행'];

// 준비 요청의 응답에 토큰 원문이 들어 있으므로 재시도할 때도 네트워크 기록을 남기지 않는다.
test.use({ trace: 'off' });

function appContent(page: Page) {
  return page.getByTestId('app-shell-content');
}

function tokenItem(page: Page, tokenName: string) {
  return appContent(page).getByRole('listitem', { name: tokenName });
}

function revokeDialog(page: Page) {
  return page.getByRole('alertdialog', { name: '토큰을 폐기할까요?' });
}

async function openRevokeDialog(page: Page, tokenName: string) {
  await appContent(page)
    .getByRole('button', { name: `${tokenName} 토큰 폐기` })
    .click();
  await expect(revokeDialog(page)).toBeVisible();
}

async function revokeTokenThroughDialog(page: Page, tokenName: string) {
  await openRevokeDialog(page, tokenName);
  await revokeDialog(page).getByRole('button', { name: '폐기' }).click();
  await expect(revokeDialog(page)).toBeHidden();
}

function connectSection(page: Page) {
  return appContent(page).getByRole('region', { name: 'MCP 연결' });
}

async function openConnectionGuide(page: Page) {
  await loginAsMember(page.context(), createUniqueName('김하나'));
  await page.goto('/agents');
  await waitForAppReady(page);
  return connectSection(page);
}

async function scrollBackToConnectLink(page: Page, width: number) {
  await page.setViewportSize({ width, height: 500 });
  const section = await openConnectionGuide(page);
  const content = appContent(page);
  const nav = content.getByRole('navigation', { name: '이 화면의 구역' });
  const link = nav.getByRole('link', { name: 'MCP 연결' });
  const title = section.getByRole('heading', { level: 2, name: 'MCP 연결' });
  const titleTop = () => title.evaluate((element) => element.getBoundingClientRect().top);

  // 위쪽 목록과 글꼴이 바뀌면 스크롤하지 않아도 제목의 위치가 달라진다.
  await expect(content.getByText('연결된 토큰이 없어요')).toBeVisible();
  await expect(content.getByText('아직 만든 에이전트가 없어요.')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await link.click();
  await expect(page).toHaveURL(/\/agents#connect$/);
  await expect(title).toBeInViewport({ ratio: 1 });
  const firstTop = await titleTop();

  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(link).toBeInViewport({ ratio: 1 });
  expect(await titleTop()).toBeGreaterThan(firstTop + 1);
  await expect(page).toHaveURL(/\/agents#connect$/);
  return { link, titleTop, firstTop };
}

function createTokenDialog(page: Page) {
  return page.getByRole('dialog', { name: '새 토큰 만들기' });
}

function createdSecretDialog(page: Page) {
  return page.getByRole('dialog', { name: '토큰을 만들었어요' });
}

async function countGreenFilledButtons(container: Locator) {
  return container.evaluate(
    (element, green) =>
      [...element.querySelectorAll('button')].filter((button) => getComputedStyle(button).backgroundColor === green)
        .length,
    BRAND_GREEN,
  );
}

function scopeOption(dialog: Locator, scopeLabel: string) {
  return dialog.getByTestId('token-scope-option').filter({ has: dialog.page().getByText(scopeLabel, { exact: true }) });
}

async function countGreenFilledElements(container: Locator) {
  return container.evaluate(
    (element, green) =>
      [element, ...element.querySelectorAll('*')].filter((node) => getComputedStyle(node).backgroundColor === green)
        .length,
    BRAND_GREEN,
  );
}

async function openTokenForm(page: Page) {
  await loginAsMember(page.context(), createUniqueName('김하나'));
  await page.goto('/agents');
  await waitForAppReady(page);
  await appContent(page).getByRole('button', { name: '새 토큰 만들기' }).first().click();
  return createTokenDialog(page);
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

    test('에이전트 계정을 만들면 목록에 이름과 배지가 보이고, 새로고침 뒤에도 남으며 이름을 누르면 그 프로필로 간다', async ({
      context,
      page,
    }) => {
      await loginAsMember(context, createUniqueName('김하나'));
      const name = createUniqueName('문서').padEnd(30, 'W');
      await page.goto('/agents');
      await waitForAppReady(page);
      const content = appContent(page);
      const trigger = content.getByRole('button', { name: '에이전트 만들기' });
      await expect(trigger).toHaveCSS('height', viewport.width < 768 ? '48px' : '40px');
      await trigger.press('Enter');
      const dialog = page.getByRole('dialog', { name: '에이전트 만들기' });
      await dialog.getByRole('textbox').fill(name);
      await dialog.getByRole('button', { name: '만들기' }).press('Enter');
      await expect(trigger).toBeFocused();

      const list = content.getByRole('list', { name: '내 에이전트 계정' });
      const row = list.getByRole('listitem').filter({ hasText: name });
      const link = row.getByRole('link', { name, exact: true });
      await expect(row.getByText('에이전트', { exact: true })).toBeVisible();
      await expect(link).toHaveAttribute('href', /^\/users\/[^/]+$/);
      expect(await row.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
      await page.reload();
      await waitForAppReady(page);
      await expect(row.getByText('에이전트', { exact: true })).toBeVisible();
      await link.click();
      await expect(page.getByRole('heading', { level: 1, name, exact: true })).toBeVisible();
    });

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

    test('폐기는 확인 다이얼로그를 거치고, 폐기한 토큰은 목록에서 사라져 새로고침 뒤에도 돌아오지 않는다', async ({
      context,
      page,
    }) => {
      await loginAsMember(context, createUniqueName('김하나'));
      const laptop = createUniqueName('내 노트북');
      const documents = createUniqueName('문서 요약 답글');
      await createAgentToken(context, {
        name: laptop,
        accountUserId: await getMyUserId(context),
        scopes: ['READ'],
        expiryDays: 365,
      });
      await createAgentToken(context, {
        name: documents,
        accountUserId: await createAgent(context, createUniqueName('문서 도우미')),
        scopes: ['READ', 'REPLY'],
        expiryDays: 365,
      });
      await page.goto('/agents');
      await waitForAppReady(page);
      const trigger = tokenItem(page, laptop).getByRole('button', { name: `${laptop} 토큰 폐기` });
      await expect(trigger).toHaveCSS('height', viewport.width < 768 ? '48px' : '40px');
      await openRevokeDialog(page, laptop);
      await revokeDialog(page).getByRole('button', { name: '취소' }).click();
      await expect(revokeDialog(page)).toBeHidden();
      await expect(trigger).toBeFocused();
      await expect(tokenItem(page, laptop)).toBeVisible();
      await page.reload();
      await waitForAppReady(page);
      await expect(tokenItem(page, laptop)).toBeVisible();
      await expect(tokenItem(page, documents)).toBeVisible();

      await revokeTokenThroughDialog(page, laptop);

      await expect(page.getByText(REVOKE_TOAST_TEXT)).toBeVisible();
      await expect(tokenItem(page, laptop)).toHaveCount(0);
      await expect(tokenItem(page, documents)).toBeVisible();
      await page.reload();
      await waitForAppReady(page);
      await expect(tokenItem(page, documents)).toBeVisible();
      await expect(tokenItem(page, laptop)).toHaveCount(0);
    });

    test('토큰을 모두 폐기하면 빈 상태를 보이고, 그린 채움은 제목 줄의 새 토큰 만들기 하나이며 빈 상태 버튼으로도 만들 수 있다', async ({
      context,
      page,
    }) => {
      await loginAsMember(context, createUniqueName('김하나'));
      const accountUserId = await getMyUserId(context);
      const names = [createUniqueName('내 노트북'), createUniqueName('요약 답글')];
      for (const name of names) {
        await createAgentToken(context, { name, accountUserId, scopes: ['READ'], expiryDays: 90 });
      }
      await page.goto('/agents');
      await waitForAppReady(page);
      for (const name of names) await revokeTokenThroughDialog(page, name);

      await expect(appContent(page).getByText('연결된 토큰이 없어요')).toBeVisible();
      await expect(appContent(page).getByRole('list', { name: '토큰 목록' })).toHaveCount(0);
      expect(await countGreenFilledElements(appContent(page))).toBe(1);
      const createButtons = appContent(page).getByRole('button', { name: '새 토큰 만들기' });
      await expect(createButtons).toHaveCount(2);
      await expect(createButtons.first()).toHaveCSS('background-color', BRAND_GREEN);

      await createButtons.nth(1).click();

      await expect(createTokenDialog(page)).toBeVisible();
    });

    test('새 토큰을 만들면 원문을 한 번 보이고 복사되며, 목록 맨 앞에 접두만 남아 새로고침 뒤에도 유지된다', async ({
      page,
      context,
    }) => {
      await loginAsMember(context, createUniqueName('김하나'));
      const previousName = createUniqueName('내 노트북');
      const tokenName = createUniqueName('Codex (회사 노트북)');
      const roomName = createUniqueName('MCP');
      const roomId = await createRoom(context, roomName);
      await createAgentToken(context, {
        name: previousName,
        accountUserId: await getMyUserId(context),
        scopes: ['READ'],
        expiryDays: 90,
      });
      await page.goto('/agents');
      await waitForAppReady(page);
      await expect(tokenItem(page, previousName)).toBeVisible();
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);
      expect(await countGreenFilledElements(appContent(page))).toBe(1);
      await appContent(page).getByRole('button', { name: '새 토큰 만들기' }).click();
      const dialog = createTokenDialog(page);
      await expect(dialog).toBeVisible();
      await expect(scopeOption(dialog, '읽기').getByRole('checkbox')).toBeChecked();
      await expect(scopeOption(dialog, '초안 쓰기').getByRole('checkbox')).toBeChecked();
      expect(await countGreenFilledButtons(dialog)).toBe(1);

      await dialog.getByRole('textbox', { name: '이름', exact: true }).fill(tokenName);
      await scopeOption(dialog, '메시지·답글').click();
      await expect(scopeOption(dialog, '메시지·답글').getByRole('checkbox')).toBeChecked();
      await dialog.getByLabel('방 이름으로 찾기').fill(roomName);
      await dialog.getByRole('button', { name: `#${roomName}`, exact: true }).click();
      await dialog.getByRole('combobox', { name: '만료' }).click();
      await page.getByRole('option', { name: '30일' }).click();
      await expect(dialog.getByRole('combobox', { name: '만료' })).toContainText('30일');
      await dialog.getByRole('button', { name: '만들기' }).click();

      const secretDialog = createdSecretDialog(page);
      const secretText = secretDialog.getByTestId('agent-token-secret');
      await expect(secretText).toBeVisible();
      const secret = await secretText.innerText();
      expect(/^bz_live_[0-9a-f]{32}$/.test(secret)).toBe(true);
      const clientConfig = appContent(page).getByTestId('mcp-client-config');
      expect(await clientConfig.evaluate((block, value) => block.textContent.includes(value), secret)).toBe(false);
      expect(await readFontFamily(secretText)).toContain('JetBrains Mono');
      await expect(secretDialog.getByText('이 값은 지금 한 번만 보여요')).toBeVisible();
      await secretDialog.getByRole('button', { name: '토큰 원문 복사' }).click();
      await expect(page.getByText('토큰을 복사했어요')).toBeVisible();
      expect(await page.evaluate(async (value) => (await navigator.clipboard.readText()) === value, secret)).toBe(true);

      await secretDialog.getByRole('button', { name: '닫기' }).click();
      await expect(secretDialog).toBeHidden();
      const config = await clientConfig.innerText();
      expect(config.includes(secret)).toBe(false);
      expect(config.includes('Bearer ${BUZZET_TOKEN}')).toBe(true);
      await connectSection(page).getByRole('button', { name: '클라이언트 설정 JSON 복사' }).click();
      await expect(page.getByText(COPY_CONFIG_TOAST_TEXT)).toBeVisible();
      expect(await page.evaluate(async (text) => (await navigator.clipboard.readText()) === text, config)).toBe(true);
      const tokenList = appContent(page).getByRole('list', { name: '토큰 목록' });
      await expect(tokenItem(page, previousName)).toHaveCount(1);
      await expect(tokenItem(page, tokenName)).toHaveCount(1);
      const createdToken = tokenList.getByRole('listitem').first();
      await expect(createdToken).toHaveAccessibleName(tokenName);
      await expect(createdToken.getByTestId('agent-token-prefix')).toHaveText(new RegExp(`^${secret.slice(0, 12)}•+`));
      await expect(createdToken.locator('[data-slot="badge"]')).toHaveText(['읽기', '초안 쓰기', '메시지·답글']);
      await expect(createdToken.getByRole('link', { name: `#${roomName}` })).toHaveAttribute(
        'href',
        `/rooms/${roomId}`,
      );
      expect(
        await page.evaluate((value) => JSON.stringify([localStorage, sessionStorage]).includes(value), secret),
      ).toBe(false);

      await page.reload();
      await waitForAppReady(page);
      await expect(tokenItem(page, tokenName)).toBeVisible();
      await expect(tokenList.getByRole('listitem').first()).toHaveAccessibleName(tokenName);

      await appContent(page).getByRole('button', { name: '새 토큰 만들기' }).click();
      await expect(createTokenDialog(page).getByRole('textbox', { name: '이름', exact: true })).toHaveValue('');
      expect(await page.evaluate((value) => document.body.textContent.includes(value), secret)).toBe(false);
    });

    test('다이얼로그는 화면 안에 들어오고, 내용을 내려도 만들기 버튼이 화면 안에 남는다', async ({ page }) => {
      const dialog = await openTokenForm(page);
      await expect(dialog).toBeVisible();

      await expect
        .poll(async () => {
          const dialogBox = await dialog.boundingBox();
          return (
            dialogBox!.x >= 0 &&
            dialogBox!.x + dialogBox!.width <= viewport.width &&
            dialogBox!.y >= 0 &&
            dialogBox!.y + dialogBox!.height <= viewport.height
          );
        })
        .toBe(true);
      await dialog.getByRole('combobox', { name: '만료' }).scrollIntoViewIfNeeded();
      await expect(dialog.getByRole('button', { name: '만들기' })).toBeInViewport({ ratio: 1 });
      const pageWidths = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }));
      expect(pageWidths.scrollWidth).toBeLessThanOrEqual(pageWidths.clientWidth);
    });

    test('범위를 하나도 고르지 않으면 오류를 보이고 토큰을 만들지 않는다', async ({ page }) => {
      const dialog = await openTokenForm(page);
      const name = createUniqueName('범위 없는 토큰');
      await dialog.getByRole('textbox', { name: '이름', exact: true }).fill(name);
      await scopeOption(dialog, '읽기').click();
      await scopeOption(dialog, '초안 쓰기').click();

      await dialog.getByRole('button', { name: '만들기' }).click();

      await expect(dialog.getByRole('alert').filter({ hasText: '범위를 하나 이상 골라 주세요.' })).toBeVisible();
      await expect(dialog).toBeVisible();
      await page.reload();
      await waitForAppReady(page);
      await expect(appContent(page).getByText('연결된 토큰이 없어요')).toBeVisible();
      await expect(tokenItem(page, name)).toHaveCount(0);
    });

    test('바로 발행 카드는 경고색 테두리이고, 고르면 권장하지 않는다는 경고가 보인다', async ({ page }) => {
      const dialog = await openTokenForm(page);
      const publishOption = scopeOption(dialog, '바로 발행');
      const destructiveColor = await publishOption
        .getByText('바로 발행', { exact: true })
        .evaluate((badge) => getComputedStyle(badge).color);
      await expect(publishOption).toHaveCSS('border-top-color', destructiveColor);

      await publishOption.click();

      await expect(dialog.getByRole('alert').filter({ hasText: '바로 발행은 권장하지 않아요' })).toBeVisible();
    });

    test('위로 스크롤한 뒤 MCP 연결 링크를 다시 누르면 구역 제목이 처음 이동한 위치로 돌아온다', async ({ page }) => {
      const { link, titleTop, firstTop } = await scrollBackToConnectLink(page, viewport.width);

      await link.click();

      await expect.poll(async () => Math.abs((await titleTop()) - firstTop)).toBeLessThanOrEqual(1);
    });

    test('같은 MCP 연결 링크를 Ctrl 또는 Cmd로 새 탭에 열면 원래 탭의 스크롤 위치가 유지된다', async ({ page }) => {
      const { link } = await scrollBackToConnectLink(page, viewport.width);
      const before = await page.evaluate(() => window.scrollY);

      const [newTab] = await Promise.all([
        page.context().waitForEvent('page'),
        link.click({ modifiers: ['ControlOrMeta'] }),
      ]);

      await expect(newTab).toHaveURL(/\/agents#connect$/);
      expect(await page.evaluate(() => window.scrollY)).toBe(before);
      await newTab.close();
    });

    test('MCP 연결 구역에서 활동 화면으로 이동하고 뒤로 가면 MCP 연결 구역이 다시 보인다', async ({ page }) => {
      const section = await openConnectionGuide(page);
      const content = appContent(page);
      const sections = content.getByRole('navigation', { name: '이 화면의 구역' });
      const menu = page.getByRole('navigation', { name: viewport.width < 768 ? '하단 메뉴' : '주 메뉴' });
      const agentsTitle = content.getByRole('heading', { level: 1, name: '에이전트와 토큰' });
      const activityTitle = content.getByRole('heading', { level: 1, name: '활동' });

      await sections.getByRole('link', { name: 'MCP 연결' }).click();
      await expect(page).toHaveURL(/\/agents#connect$/);
      await menu.getByRole('link', { name: /^활동/ }).click();
      await expect(page).toHaveURL(/\/activity$/);
      await expect(activityTitle).toBeVisible();
      await expect(agentsTitle).toBeHidden();

      await page.goBack();

      await expect(page).toHaveURL(/\/agents#connect$/);
      await expect(agentsTitle).toBeVisible();
      await expect(section).toBeVisible();
      await expect(activityTitle).toBeHidden();
    });

    test('MCP 연결: 엔드포인트는 실제 주소로 표시되고, 설정 JSON을 복사하면 토스트가 뜨며 클립보드에 유효한 JSON이 들어간다', async ({
      page,
      context,
    }) => {
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);
      const section = await openConnectionGuide(page);
      await section.scrollIntoViewIfNeeded();
      const endpoint = `${readRequiredEnvironmentVariable('API_URL')}/mcp`;
      await expect(section.getByTestId('mcp-endpoint')).toHaveText(endpoint);
      await expect(section.getByText('가정한 예시 주소')).toHaveCount(0);
      const clientConfig = section.getByTestId('mcp-client-config');
      expect(await readFontFamily(clientConfig)).toContain('JetBrains Mono');

      await section.getByRole('button', { name: '클라이언트 설정 JSON 복사' }).click();

      await expect(page.getByText(COPY_CONFIG_TOAST_TEXT)).toBeVisible();
      const copiedText = await page.evaluate(() => navigator.clipboard.readText());
      expect(copiedText).toBe(await clientConfig.textContent());
      expect(JSON.parse(copiedText).mcpServers.buzzet).toEqual({
        type: 'http',
        url: endpoint,
        headers: { Authorization: 'Bearer ${BUZZET_TOKEN}' },
      });
      expect(copiedText).not.toContain('bz_live_');
    });

    test('도구 7개가 이름(모노), 설명, 범위 칩 한 줄로 보이고, MCP 구역에는 그린 채움이 없다', async ({ page }) => {
      const section = await openConnectionGuide(page);
      const toolRows = section.getByRole('list', { name: 'MCP 도구 목록' }).getByRole('listitem');
      await expect(toolRows.getByTestId('mcp-tool-name')).toHaveText(MCP_TOOL_NAMES);
      await expect(toolRows.locator('[data-slot="badge"]')).toHaveText(MCP_TOOL_SCOPE_LABELS);
      expect(await readFontFamily(toolRows.first().getByTestId('mcp-tool-name'))).toContain('JetBrains Mono');
      expect(await countGreenFilledElements(section)).toBe(0);

      const replyRow = section.getByRole('listitem', { name: 'reply' });
      await replyRow.scrollIntoViewIfNeeded();
      const nameBox = (await replyRow.getByTestId('mcp-tool-name').boundingBox())!;
      const badgeBox = (await replyRow.locator('[data-slot="badge"]').boundingBox())!;
      const descriptionBox = (await replyRow.getByText('메시지나 글의 특정 줄에 답글을 달아요.').boundingBox())!;
      // 이름과 칩은 어느 너비에서나 같은 줄이다. 데스크톱은 설명도 같은 줄이고, 모바일은 설명이 그 아래 줄로 내려간다.
      expect(badgeBox.y).toBeLessThan(nameBox.y + nameBox.height);
      if (viewport.width < 640) {
        expect(descriptionBox.y).toBeGreaterThanOrEqual(nameBox.y + nameBox.height);
      } else {
        expect(descriptionBox.y).toBeLessThan(nameBox.y + nameBox.height);
      }
    });
  });
}

test('폐기에 실패하면 폐기 버튼에 초점이 남고 Enter로 다시 시도해 폐기한다', async ({ context, page }) => {
  await loginAsMember(context, createUniqueName('김하나'));
  const name = createUniqueName('내 노트북');
  const { id } = await createAgentToken(context, {
    name,
    accountUserId: await getMyUserId(context),
    scopes: ['READ'],
    expiryDays: 365,
  });
  await page.goto('/agents');
  await waitForAppReady(page);
  await openRevokeDialog(page, name);
  const confirm = revokeDialog(page).getByRole('button', { name: '폐기' });
  const firstDelete = Promise.withResolvers<void>();
  await page.route(
    `**/api/agent-tokens/${id}`,
    async (route) => {
      if (route.request().method() !== 'DELETE') return route.continue();
      await firstDelete.promise;
      await route.fulfill({ status: 500 });
    },
    { times: 1 },
  );

  await confirm.press('Enter');
  await expect(confirm).toBeDisabled();
  firstDelete.resolve();
  await expect(page.getByText('토큰을 폐기하지 못했어요. 잠시 후 다시 시도해 주세요.')).toBeVisible();
  await expect(confirm).toBeFocused();
  await page.keyboard.press('Enter');

  await expect(page.getByText(REVOKE_TOAST_TEXT)).toBeVisible();
  await expect(revokeDialog(page)).toBeHidden();
  await expect(tokenItem(page, name)).toHaveCount(0);
});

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

test.describe('MCP 연결 (모바일 390px 배치)', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('설정 JSON의 긴 줄은 페이지가 아니라 코드 블록 안에서만 가로로 스크롤된다', async ({ page }) => {
    await loginAsMember(page.context(), createUniqueName('김하나'));
    await page.goto('/agents#connect');
    await waitForAppReady(page);
    const clientConfig = appContent(page).getByTestId('mcp-client-config');
    await expect(clientConfig).toBeVisible();

    const configWidths = await clientConfig.evaluate((element) => ({
      scrollWidth: element.scrollWidth,
      clientWidth: element.clientWidth,
    }));
    expect(configWidths.scrollWidth).toBeGreaterThan(configWidths.clientWidth);
    const configBox = (await clientConfig.boundingBox())!;
    expect(configBox.x + configBox.width).toBeLessThanOrEqual(390);
    const pageWidths = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(pageWidths.scrollWidth).toBeLessThanOrEqual(pageWidths.clientWidth);

    await clientConfig.evaluate((element) => element.scrollBy({ left: 200 }));
    await expect.poll(() => clientConfig.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);
    expect(await page.evaluate(() => window.scrollX)).toBe(0);
  });
});
