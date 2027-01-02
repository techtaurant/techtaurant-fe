import { expect, type Locator, type Page, test } from '@playwright/test';

import { registerLink } from './common/link';
import { loginAsMember } from './common/member';
import { createRoom } from './common/room';
import { createUniqueName } from './common/unique-name';

const BRAND_GREEN = 'rgb(30, 215, 96)';
const NOT_FOUND_TITLE = '링크를 찾을 수 없어요';

function getContent(page: Page) {
  return page.getByTestId('app-shell-content');
}

function getHero(page: Page) {
  return page.getByTestId('link-hero');
}

function getOpenOriginalLink(page: Page) {
  return getHero(page).getByRole('link', { name: '원문 열기 (새 탭에서 열림)' });
}

// 화면에 보이는 버튼과 링크 중 그린으로 채운 것(주 버튼)을 센다.
function countVisibleGreenControls(container: Locator) {
  return container.evaluate(
    (element, green) =>
      [...element.querySelectorAll('button, a')].filter(
        (control) => control.checkVisibility() && getComputedStyle(control).backgroundColor === green,
      ).length,
    BRAND_GREEN,
  );
}

test.describe('링크 화면 (데스크톱 1440px, 다크)', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('머리 영역은 hue 세로 그라데이션 위 128px 도메인 타일 오른쪽에 32px 굵은 제목과 메타 한 줄을 두고, 원문 열기는 테두리 알약이라 입력창에 쓰기 전에는 화면에 그린 채움이 없다', async ({
    context,
    page,
  }) => {
    const name = createUniqueName('코틀린김');
    await loginAsMember(context, name);
    const roomId = await createRoom(context, createUniqueName('데이터베이스'));
    const domain = `${createUniqueName('pg')}.example`;
    const url = `https://${domain}/docs/release-18.html`;
    const { linkId, messageId } = await registerLink(context, { url, roomIds: [roomId] });
    expect(messageId).toBeTruthy();
    const response = await page.goto(`/links/${linkId}`);
    expect(response?.status()).toBe(200);
    const serverTitle = await page.evaluate(
      (html) =>
        new DOMParser().parseFromString(html, 'text/html').querySelector('[data-testid="link-hero"] h1')?.textContent,
      await response!.text(),
    );
    expect(serverTitle).toBe('release-18.html');

    const hero = getHero(page);
    const title = hero.getByRole('heading', { level: 1, name: 'release-18.html' });
    await expect(title).toHaveCSS('font-size', '32px');
    await expect(title).toHaveCSS('font-weight', '800');
    expect(await hero.evaluate((element) => getComputedStyle(element).backgroundImage)).toContain('linear-gradient');

    const domainTileBox = await page.getByTestId('link-domain-tile').boundingBox();
    const titleBox = await title.boundingBox();
    expect([domainTileBox?.width, domainTileBox?.height]).toEqual([128, 128]);
    expect(titleBox?.x ?? 0).toBeGreaterThan((domainTileBox?.x ?? 0) + 128);
    await expect(hero).toContainText(`${domain}·${name}님이 처음 등록`);
    await expect(page.getByTestId('link-canonical-url')).toHaveText(`정규 주소: ${domain}/docs/release-18.html`);

    const openOriginalLink = getOpenOriginalLink(page);
    await expect(openOriginalLink).toHaveAttribute('href', url);
    await expect(openOriginalLink).toHaveAttribute('target', '_blank');
    await expect(openOriginalLink).not.toHaveCSS('background-color', BRAND_GREEN);
    expect(await countVisibleGreenControls(getContent(page))).toBe(0);
  });

  test('등록되지 않은 UUID로 상세 주소를 열면 서버가 404로 응답한다', async ({ page }) => {
    const response = await page.goto('/links/00000000-0000-4000-8000-000000000001');
    expect(response?.status()).toBe(404);
    await expect(getContent(page).getByRole('heading', { name: NOT_FOUND_TITLE })).toBeVisible();
  });

  test('없는 링크 id면 찾을 수 없다는 안내와 링크 검색 버튼 하나를 보인다', { tag: '@no-api' }, async ({ page }) => {
    const response = await page.goto('/links/missing-link');
    expect(response?.status()).toBe(404);

    await expect(getContent(page).getByRole('heading', { level: 1, name: NOT_FOUND_TITLE })).toBeVisible();
    await expect(getHero(page)).toHaveCount(0);
    expect(await countVisibleGreenControls(getContent(page))).toBe(1);

    await getContent(page).getByRole('link', { name: '링크 검색' }).click();
    await expect(page).toHaveURL('/search?tab=links');
  });
});
