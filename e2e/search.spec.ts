import { type BrowserContext, expect, type Page, test } from '@playwright/test';

import { registerLink } from './common/link';
import { getMyUserId, loginAsMember } from './common/member';
import { publishPost } from './common/post';
import { createRoom } from './common/room';
import { createUniqueName } from './common/unique-name';

const BRAND_GREEN = 'rgb(30, 215, 96)';
const FOREGROUND_DARK = 'rgb(255, 255, 255)';
const MUTED_TEXT_DARK = 'rgb(179, 179, 179)';

const viewports = [
  { name: '데스크톱 1440px', width: 1440, height: 900, chipHeight: 36, clearButtonHeight: 40 },
  { name: '모바일 390px', width: 390, height: 844, chipHeight: 44, clearButtonHeight: 44 },
];

const getSearchInput = (page: Page) => page.getByRole('textbox', { name: '검색어' });
const getChip = (page: Page, label: string) =>
  page.getByRole('group', { name: '검색 결과 종류' }).getByRole('button', { name: new RegExp(`^${label}`) });

async function prepareRooms(context: BrowserContext) {
  for (const label of ['성능', 'MCP', '백엔드', '프론트엔드']) {
    await createRoom(context, createUniqueName(label));
  }
}

async function prepareSearch(context: BrowserContext) {
  const keyword = createUniqueName('pg');
  await loginAsMember(context, createUniqueName('김디비'));
  const roomId = await createRoom(context, keyword);
  await registerLink(context, { url: `https://${keyword}.example/docs/release.html`, roomIds: [roomId] });
  return { keyword, roomId };
}

for (const { name, width, height, chipHeight, clearButtonHeight } of viewports) {
  test.describe(`검색 화면 (${name})`, () => {
    test.use({ viewport: { width, height } });

    test('검색어가 없으면 지금 활발한 방을 hue 타일 격자로 보이고, 타일을 누르면 그 방으로 간다', async ({
      page,
      context,
    }) => {
      await loginAsMember(context, createUniqueName('방탐색'));
      await prepareRooms(context);
      await page.goto('/search');

      const roomTiles = page.getByTestId('active-room-tiles').getByRole('link');
      await expect(roomTiles).toHaveCount(4);
      const tileBoxes = await Promise.all([0, 1, 2, 3].map((tileIndex) => roomTiles.nth(tileIndex).boundingBox()));
      const tileRowTops = new Set(tileBoxes.map((tileBox) => Math.round(tileBox?.y ?? -1)));
      expect(tileRowTops.size).toBe(width >= 768 ? 1 : 2);
      for (const tileBox of tileBoxes) {
        expect(tileBox?.height ?? 0).toBeGreaterThanOrEqual(112);
      }
      await expect(roomTiles.first().locator('[data-slot="card"]')).toBeVisible();

      const greenFillCount = await page.getByTestId('app-shell-content').evaluate((content, brandGreen) => {
        return [...content.querySelectorAll('*')].filter(
          (element) => getComputedStyle(element).backgroundColor === brandGreen,
        ).length;
      }, BRAND_GREEN);
      expect(greenFillCount).toBe(0);
      const hasHorizontalScroll = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      expect(hasHorizontalScroll).toBe(false);

      const firstRoom = await roomTiles.first().getAttribute('href');
      expect(firstRoom).toMatch(/^\/rooms\//);
      await roomTiles.first().click();
      await expect(page).toHaveURL(firstRoom!);
    });

    test('결과가 없으면 다른 종류나 다른 검색어를 권하고, 권한 대로 누르면 결과가 보인다', async ({
      context,
      page,
    }) => {
      const name = createUniqueName('김디비');
      await loginAsMember(context, name);
      await prepareRooms(context);
      await page.goto(`/search?query=${encodeURIComponent(name)}&tab=rooms`);
      await expect(page.getByRole('list', { name: '추천 검색어' })).toHaveCount(0);
      const suggestedTabButton = page.getByRole('button', { name: '사람 결과 1개 보기' });
      await expect(suggestedTabButton).toBeVisible();
      expect((await suggestedTabButton.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(width < 768 ? 44 : 40);
      await suggestedTabButton.click();
      await expect(page).toHaveURL(`/search?query=${encodeURIComponent(name)}&tab=people`);
      await expect(page.getByTestId('search-results-people').getByRole('link', { name })).toBeVisible();

      await getSearchInput(page).fill(createUniqueName('없는낱말'));
      const buttons = page.getByRole('list', { name: '추천 검색어' }).getByRole('button');
      await expect(buttons).toHaveCount(4);
      const roomName = await buttons.first().innerText();
      await buttons.first().click();
      await expect(getSearchInput(page)).toHaveValue(roomName);
      await expect(getChip(page, '전체')).toHaveAttribute('aria-pressed', 'true');
      await expect(
        page.getByTestId('search-results-rooms').getByRole('link').filter({ hasText: roomName }).first(),
      ).toBeVisible();
    });

    test('입력과 칩 선택이 주소의 q와 tab에 남는다', async ({ context, page }) => {
      const { keyword } = await prepareSearch(context);
      await page.goto('/search');

      await getSearchInput(page).fill(keyword);
      await expect(page).toHaveURL(`/search?query=${keyword}`);
      await expect(getChip(page, '링크')).toHaveAccessibleName('링크, 결과 1개');

      await getChip(page, '방').click();
      await expect(page).toHaveURL(`/search?query=${keyword}&tab=rooms`);
      await expect(page.getByTestId('search-results-rooms').getByRole('link')).toHaveCount(1);

      await page.reload();
      await expect(getSearchInput(page)).toHaveValue(keyword);
      await expect(getChip(page, '방')).toHaveAttribute('aria-pressed', 'true');
    });

    test('전체 탭의 첫 결과는 가장 잘 맞는 결과로 크게 보이고 그 화면으로 간다', async ({ context, page }) => {
      const { keyword, roomId } = await prepareSearch(context);
      await page.goto(`/search?query=${keyword}`);

      const content = page.getByTestId('app-shell-content');
      const bestResult = content.getByRole('region', { name: '가장 잘 맞는 결과' }).getByRole('link');
      await expect(bestResult).toContainText(keyword);
      await expect(bestResult.getByText(keyword, { exact: true })).toHaveCSS('font-size', '32px');
      await expect(content.getByRole('heading', { level: 2 })).toHaveText(['가장 잘 맞는 결과', '글', '링크', '방']);

      await bestResult.click();
      await expect(page).toHaveURL(`/rooms/${roomId}`);
    });

    test('주소로 바로 열면 같은 검색어와 탭이 선택되고, 새로고침해도 그대로다', async ({ context, page }) => {
      const memberName = createUniqueName('김디비');
      await loginAsMember(context, memberName);
      const userId = await getMyUserId(context);

      await page.goto(`/search?query=${encodeURIComponent(memberName)}&tab=people`);

      await expect(getSearchInput(page)).toHaveValue(memberName);
      await expect(getChip(page, '사람')).toHaveAttribute('aria-pressed', 'true');
      await expect(getChip(page, '전체')).toHaveAttribute('aria-pressed', 'false');
      const memberLink = page.getByTestId('search-results-people').getByRole('link', { name: memberName });
      await expect(memberLink).toHaveAttribute('href', `/users/${userId}`);

      await page.reload();

      await expect(getSearchInput(page)).toHaveValue(memberName);
      await expect(getChip(page, '사람')).toHaveAttribute('aria-pressed', 'true');
    });

    test('검색 입력은 48px 알약, 칩은 알약이고, 그린 채움과 가로 넘침이 없다', async ({ context, page }) => {
      const keyword = createUniqueName('낱말');
      await loginAsMember(context, createUniqueName('김디비'));
      await publishPost(context, { title: `${keyword} 입문`, content: '본문', tags: [createUniqueName('e2e')] });

      await page.goto(`/search?query=${encodeURIComponent(keyword)}`);
      await expect(getChip(page, '글')).toHaveAccessibleName('글, 결과 1개');

      const inputGroup = page.locator('[data-slot="input-group"]');
      await expect(inputGroup).toHaveCSS('height', '48px');
      // rounded-full은 아주 큰 반지름이라, 높이의 절반 이상이면 알약이다.
      const getRadius = (element: Element) => Number.parseFloat(getComputedStyle(element).borderTopLeftRadius);
      expect(await inputGroup.evaluate(getRadius)).toBeGreaterThanOrEqual(24);
      const clearButtonBox = await page.getByRole('button', { name: '검색어 지우기' }).boundingBox();
      expect(clearButtonBox?.height).toBeGreaterThanOrEqual(clearButtonHeight);

      const selectedChip = getChip(page, '전체');
      await expect(selectedChip).toHaveCSS('height', `${chipHeight}px`);
      expect(await selectedChip.evaluate(getRadius)).toBeGreaterThanOrEqual(chipHeight / 2);
      await expect(selectedChip).toHaveCSS('background-color', FOREGROUND_DARK);
      await expect(getChip(page, '글')).not.toHaveCSS('background-color', FOREGROUND_DARK);

      const greenFillCount = await page.getByTestId('app-shell-content').evaluate((content, brandGreen) => {
        const elements = [...content.querySelectorAll('*')];
        return elements.filter((element) => getComputedStyle(element).backgroundColor === brandGreen).length;
      }, BRAND_GREEN);
      expect(greenFillCount).toBe(0);

      const hasHorizontalScroll = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      expect(hasHorizontalScroll).toBe(false);
    });

    test('본문에만 맞은 글은 첫 일치 주변 스니펫으로 보이고, 맞는 글자만 흰색 굵게 강조한다', async ({
      context,
      page,
    }) => {
      const keyword = createUniqueName('낱말');
      const title = createUniqueName('본문에서 찾는 글');
      // 첫 일치의 앞 40자부터 뒤 90자까지 잘리므로 앞뒤를 그보다 길게 쓴다.
      const longText = '리눅스 커널이 바뀐 뒤로 디스크를 읽는 방법이 달라졌어요. '.repeat(5);
      await loginAsMember(context, createUniqueName('김디비'));
      await publishPost(context, {
        title,
        content: `${longText}${keyword} 설정을 켰어요. ${longText}`,
        tags: [createUniqueName('e2e')],
      });

      await page.goto(`/search?query=${encodeURIComponent(keyword)}&tab=posts`);

      const snippet = page
        .getByTestId('search-results-posts')
        .getByRole('link', { name: title })
        .getByTestId('search-result-snippet');
      await expect(snippet).toHaveText(new RegExp(`^… .*${keyword} 설정을 켰어요\\..* …$`));
      await expect(snippet).toHaveCSS('color', MUTED_TEXT_DARK);

      const highlightedText = snippet.locator('mark');
      await expect(highlightedText).toHaveText([keyword]);
      await expect(highlightedText).toHaveCSS('color', FOREGROUND_DARK);
      await expect(highlightedText).toHaveCSS('font-weight', '700');
      await expect(highlightedText).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    });
  });
}
