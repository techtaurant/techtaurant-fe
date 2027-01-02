import { expect, type Locator, type Page, test } from '@playwright/test';

// 검색 입력칸은 가운데 열의 왼쪽과 위에서 각각 16px 떨어진다.
const PAGE_GUTTER = 16;
const PAGE_TOP = 16;
const PAGE_COLUMN_WIDTH = 640;
// 오른쪽 보조 열 몫(내용 320px + 양옆 16px)이다. 보조 열은 화면 1280px부터 보인다.
const PAGE_ASIDE_WIDTH = 352;
const MOBILE_APP_BAR_HEIGHT = 56;

const viewports = [
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1024, height: 800 },
  { width: 1280, height: 900 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1000 },
];

const pages = [
  {
    name: '검색',
    path: '/search',
    hasAside: false,
    getFirstContent: (page: Page) => page.getByTestId('app-shell-content').locator('[data-slot="input-group"]'),
  },
];

// 로딩 뼈대가 실제 화면으로 바뀌는 순간에는 요소가 잠깐 없어 값이 비므로, 자리를 얻을 때까지 다시 잰다.
async function getBox(locator: Locator) {
  let box: Awaited<ReturnType<Locator['boundingBox']>> = null;
  await expect(async () => {
    box = await locator.boundingBox();
    expect(box).not.toBeNull();
  }).toPass({ timeout: 5_000 });
  return box!;
}

function getPagePanelBox(page: Page) {
  return getBox(page.locator('[data-slot="sidebar-inset"]'));
}

for (const viewport of viewports) {
  test.describe(`페이지 틀 ${viewport.width}px`, () => {
    test.use({ viewport });

    for (const { name, path, hasAside, getFirstContent } of pages) {
      test(
        `${name} 화면의 가운데 열과 첫 콘텐츠가 기준 위치에 있고 가로로 넘치지 않는다`,
        { tag: '@no-api' },
        async ({ page }) => {
          await page.goto(path);

          // 1023px 이하에서는 화면이 그려진 뒤 사이드바가 레일로 접히므로 자리를 잡을 때까지 다시 잰다.
          await expect(async () => {
            const panelBox = await getPagePanelBox(page);
            // 오른쪽 보조 열이 보이면 가운데 열은 보조 열 몫을 뺀 나머지 자리의 가운데에, 아니면 본문 패널의 가운데에 있다.
            const isAsideVisible = hasAside && viewport.width >= 1280;
            const centreWidth = panelBox.width - (isAsideVisible ? PAGE_ASIDE_WIDTH : 0);
            const columnWidth = Math.min(PAGE_COLUMN_WIDTH, centreWidth);
            const columnLeft = panelBox.x + (centreWidth - columnWidth) / 2;
            const columnBox = await getBox(page.locator('[data-slot="page-column"]').first());
            expect(columnBox.width).toBe(columnWidth);
            expect(columnBox.x).toBe(columnLeft);

            const firstContentBox = await getBox(getFirstContent(page));
            expect(firstContentBox.x).toBe(columnLeft + PAGE_GUTTER);
            if (name !== '홈') {
              const contentTop = viewport.width < 768 ? MOBILE_APP_BAR_HEIGHT : panelBox.y;
              expect(firstContentBox.y).toBe(contentTop + PAGE_TOP);
            }
          }).toPass({ timeout: 10_000 });
          expect(
            await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth),
          ).toBe(false);
        },
      );
    }
  });
}
