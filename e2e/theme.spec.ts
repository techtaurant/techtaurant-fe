import { expect, type Page, test } from '@playwright/test';

const THEME_STORAGE_KEY = 'theme';

const DARK = { background: 'rgb(18, 18, 18)', foreground: 'rgb(255, 255, 255)', card: 'rgb(24, 24, 24)' };

const LIGHT = { background: 'rgb(243, 243, 243)', foreground: 'rgb(18, 18, 18)', card: 'rgb(255, 255, 255)' };

async function expectThemeColors(page: Page, colors: typeof DARK) {
  await expect(page.locator('body')).toHaveCSS('background-color', colors.background);
  await expect(page.locator('body')).toHaveCSS('color', colors.foreground);
  await expect(page.locator('[data-slot="sidebar-inset"]')).toHaveCSS('background-color', colors.card);
}

test.describe('테마', { tag: '@no-api' }, () => {
  test('처음 열면 다크 테마다', async ({ page }) => {
    await page.goto('/search');

    await expect(page.locator('html')).toHaveClass(/\bdark\b/);
    await expectThemeColors(page, DARK);
  });

  test('theme을 light로 두고 새로고침하면 라이트 테마다', async ({ page }) => {
    await page.goto('/search');
    await page.evaluate((key) => localStorage.setItem(key, 'light'), THEME_STORAGE_KEY);

    await page.reload();

    await expect(page.locator('html')).toHaveClass(/\blight\b/);
    await expect(page.locator('html')).not.toHaveClass(/\bdark\b/);
    await expectThemeColors(page, LIGHT);
  });

  test('앱 스크립트가 실행되기 전에도 저장된 테마로 그린다(깜빡임 방지)', async ({ page }) => {
    await page.addInitScript((key) => localStorage.setItem(key, 'light'), THEME_STORAGE_KEY);
    // 앱 번들을 막아 hydration이 일어나지 않게 하고, HTML에 들어 있는 테마 스크립트만으로 라이트가 적용되는지 본다.
    let abortedScriptCount = 0;
    await page.route('**/_next/static/chunks/**/*.js', (route) => {
      abortedScriptCount += 1;
      return route.abort();
    });

    await page.goto('/search');

    expect(abortedScriptCount).toBeGreaterThan(0);
    await expect(page.locator('html')).toHaveClass(/\blight\b/);
    await expect(page.locator('body')).toHaveCSS('background-color', LIGHT.background);
  });

  test('화면 글자는 Pretendard, 긴 글 본문은 Noto Serif KR로 그린다', async ({ page }) => {
    await page.goto('/search');
    await page.evaluate(() => document.fonts.ready);

    const bodyFontFamily = await page.locator('body').evaluate((element) => getComputedStyle(element).fontFamily);
    expect(bodyFontFamily).toContain('Pretendard Variable');
    const readingFontFamily = await page
      .locator('html')
      .evaluate((element) => getComputedStyle(element).getPropertyValue('--font-noto-serif-kr'));
    expect(readingFontFamily).toContain('Noto Serif KR');

    // check는 글꼴 선언이 아예 없어도 true를 돌려주므로, 내려받은 글꼴이 있는지도 함께 본다.
    const isPretendardLoaded = await page.evaluate(() => {
      const hasDownloadedFont = [...document.fonts].some(
        ({ family, status }) => family.includes('Pretendard Variable') && status === 'loaded',
      );
      return hasDownloadedFont && document.fonts.check('16px "Pretendard Variable"', '가');
    });
    expect(isPretendardLoaded).toBe(true);
  });
});
