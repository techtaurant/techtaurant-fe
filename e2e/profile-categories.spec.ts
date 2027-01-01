import { expect, type Locator, type Page, test } from '@playwright/test';

import { waitForAppReady } from './common/app-ready';
import { getMyUserId, loginAsMember } from './common/member';
import { createOrganization } from './common/organization';
import { publishPost } from './common/post';
import { createUniqueName } from './common/unique-name';

// 프로필 블로그 탭의 카테고리 경로 표시와 카테고리 목록을 확인한다. 목록은 본문 영역이 넓으면 글 열 왼쪽 여백에, 좁으면 "카테고리 보기" 시트에 있다.

// 다크 기본 테마의 본문 글자(#FFFFFF), 보조 글자(#B3B3B3), 배경(#121212)
const FOREGROUND = 'rgb(255, 255, 255)';
const MUTED_FOREGROUND = 'rgb(179, 179, 179)';
const BRAND_GREEN = 'rgb(30, 215, 96)';

const DEEP_CATEGORY_PATH = '백엔드/링크 처리/URL 정규화/쿼리 문자열 정리/추적 파라미터 제거';
// 발행 뒤 맨 위 카테고리: 백엔드 2개(링크, 5단계), PostgreSQL 2개(성능, 운영), MySQL 1개(글 수가 같으면 한국어 정렬이라 한글이 앞)
const MY_EXTRA_POST_CATEGORY_PATHS = ['PostgreSQL/성능', 'PostgreSQL/운영', 'MySQL/스키마 변경', DEEP_CATEGORY_PATH];

const viewports = [
  { name: '데스크톱 1440px', width: 1440, height: 900, hasCategoryRail: true },
  { name: '태블릿 768px', width: 768, height: 1024, hasCategoryRail: false },
  { name: '모바일 390px', width: 390, height: 844, hasCategoryRail: false },
];

function getCategoryTree(page: Page) {
  return page.getByRole('navigation', { name: '카테고리', exact: true });
}

function getCategoryRail(page: Page) {
  return page.getByTestId('category-rail');
}

function getCategorySheetButton(page: Page) {
  return page.getByRole('button', { name: '카테고리 보기' });
}

function getCategorySheet(page: Page) {
  return page.getByRole('dialog', { name: '카테고리' });
}

function getSelectedCategoryParam(page: Page) {
  return new URL(page.url()).searchParams.get('category');
}

// 좁은 화면이면 시트를 열고, 넓은 화면이면 왼쪽에 있는 목록을 그대로 쓴다.
async function showCategoryTree(page: Page, hasCategoryRail: boolean) {
  if (!hasCategoryRail && (await getCategorySheet(page).count()) === 0) {
    await getCategorySheetButton(page).click();
  }
  await expect(getCategoryTree(page)).toBeVisible();
  return getCategoryTree(page);
}

async function getBox(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error('화면에 보이지 않는 요소의 위치는 잴 수 없다.');
  return box;
}

async function expectNoHorizontalScroll(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
}

function getBreadcrumbs(page: Page) {
  return page.getByRole('navigation', { name: '글 주인과 카테고리' });
}

async function publishMyExtraPosts(page: Page, extraCategoryPaths = MY_EXTRA_POST_CATEGORY_PATHS) {
  const context = page.context();
  await loginAsMember(context, createUniqueName('김디비'));
  const postsPath = `/users/${await getMyUserId(context)}?tab=posts`;
  const tags = [createUniqueName('태그')];
  for (const categoryPath of ['백엔드/링크', ...extraCategoryPaths]) {
    await publishPost(context, { title: `${categoryPath} 정리`, categoryPath, content: '본문', tags });
  }
  const name = createUniqueName('운영 DB 길드');
  const organizationId = await createOrganization(context, { name });
  await publishPost(context, {
    title: '조직으로 발행한 글',
    categoryPath: 'PostgreSQL/성능',
    content: '본문',
    tags,
    organizationId,
  });
  await page.goto(postsPath);
  await waitForAppReady(page);
  return { postsPath, name, organizationId };
}

for (const viewport of viewports) {
  test.describe(`프로필 블로그 탭의 카테고리 경로와 탐색기 (${viewport.name})`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    test('경로 표시는 13px 보조색이고 마지막 단계만 본문 글자색이다', async ({ page }) => {
      const { name } = await publishMyExtraPosts(page, []);

      const breadcrumb = getBreadcrumbs(page).filter({ hasText: '성능' });
      await expect(breadcrumb.getByRole('list')).toHaveCSS('font-size', '13px');
      await expect(breadcrumb.getByRole('link', { name })).toHaveCSS('color', MUTED_FOREGROUND);
      await expect(breadcrumb.getByRole('link', { name: 'PostgreSQL' })).toHaveCSS('color', MUTED_FOREGROUND);
      await expect(breadcrumb.getByRole('link', { name: '성능' })).toHaveCSS('color', FOREGROUND);
    });

    test('조직 글 경로의 단계를 누르면 조직 화면 글 탭의 그 카테고리로 간다', async ({ page }) => {
      const { organizationId } = await publishMyExtraPosts(page, []);

      await getBreadcrumbs(page).filter({ hasText: '성능' }).getByRole('link', { name: '성능' }).click();

      await expect.poll(() => new URL(page.url()).pathname).toBe(`/orgs/${organizationId}`);
      const searchParams = new URL(page.url()).searchParams;
      expect(searchParams.get('tab')).toBe('posts');
      expect(searchParams.get('category')).toBe('PostgreSQL/성능');
    });

    test('5단계 경로가 줄을 바꿔도 가로로 넘치지 않는다', async ({ page }) => {
      await publishMyExtraPosts(page);

      const deepBreadcrumb = getBreadcrumbs(page).filter({ hasText: '추적 파라미터 제거' });
      await expect(deepBreadcrumb.getByRole('link')).toHaveCount(6);
      const breadcrumbBox = await deepBreadcrumb.boundingBox();
      expect(breadcrumbBox).not.toBeNull();
      expect((breadcrumbBox?.x ?? 0) + (breadcrumbBox?.width ?? 0)).toBeLessThanOrEqual(viewport.width);
      const hasHorizontalScroll = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      expect(hasHorizontalScroll).toBe(false);

      // 390px에서는 다섯 단계가 한 줄에 들어가지 않아 두 줄 이상이 된다.
      if (viewport.width === 390) {
        const linkTops = await deepBreadcrumb
          .getByRole('link')
          .evaluateAll((links) => links.map((link) => Math.round(link.getBoundingClientRect().top)));
        expect(new Set(linkTops).size).toBeGreaterThan(1);
      }
    });

    test('한 단계씩 내려가고 상위 카테고리와 전체로 올라오며, 새로고침과 뒤로 가기에도 고른 값이 맞는다', async ({
      page,
    }) => {
      const { postsPath } = await publishMyExtraPosts(page);

      let categoryTree = await showCategoryTree(page, viewport.hasCategoryRail);
      await categoryTree.getByRole('link', { name: 'PostgreSQL, 글 2개' }).click();
      await expect(page).toHaveURL(/tab=posts&category=PostgreSQL$/);
      await expect(categoryTree.getByRole('link', { name: 'PostgreSQL, 글 2개' })).toHaveAttribute(
        'aria-current',
        'page',
      );

      await categoryTree.getByRole('link', { name: '운영, 글 1개' }).click();
      await expect.poll(() => getSelectedCategoryParam(page)).toBe('PostgreSQL/운영');
      await expect(getCategorySheet(page)).toHaveCount(0);
      await expect(page.getByRole('link', { name: '블로그 글 PostgreSQL/운영 정리' })).toBeVisible();
      await expect(page.getByRole('link', { name: '블로그 글 PostgreSQL/성능 정리' })).toHaveCount(0);

      await page.reload();
      await expect(page.getByRole('link', { name: '블로그 글 PostgreSQL/운영 정리' })).toBeVisible();
      await expect(page.getByRole('link', { name: '블로그 글 PostgreSQL/성능 정리' })).toHaveCount(0);

      categoryTree = await showCategoryTree(page, viewport.hasCategoryRail);
      await expect(categoryTree.getByRole('link', { name: '운영, 글 1개' })).toHaveAttribute('aria-current', 'page');
      await categoryTree.getByRole('link', { name: 'PostgreSQL, 글 2개' }).click();
      await expect.poll(() => getSelectedCategoryParam(page)).toBe('PostgreSQL');

      await categoryTree.getByRole('link', { name: '전체, 글 5개' }).click();
      await expect(page).toHaveURL(postsPath);
      await expect(page.getByRole('region', { name: /조직으로 발행한 글/ })).toBeVisible();

      await page.goBack();
      await expect.poll(() => getSelectedCategoryParam(page)).toBe('PostgreSQL');
      await expect(page.getByRole('link', { name: /^블로그 글 PostgreSQL/ })).toHaveCount(2);
      await page.goBack();
      await expect.poll(() => getSelectedCategoryParam(page)).toBe('PostgreSQL/운영');
      await expect(page.getByRole('link', { name: /^블로그 글 PostgreSQL/ })).toHaveCount(1);
    });

    test('5단계 카테고리를 바로 열면 거기까지 펼쳐져 있고, 긴 이름도 글 열과 화면을 넘지 않는다', async ({ page }) => {
      const longName = 'averyveryverylongunbrokenname';
      const { postsPath } = await publishMyExtraPosts(page, [DEEP_CATEGORY_PATH, `백엔드/${longName}`]);
      await page.goto(`${postsPath}&category=${encodeURIComponent(DEEP_CATEGORY_PATH)}`);
      const firstPostRow = page.getByRole('tabpanel').getByRole('article').first();
      await expect(firstPostRow).toBeVisible();
      await expectNoHorizontalScroll(page);
      const postColumnBox = await getBox(firstPostRow);

      const categoryTree = await showCategoryTree(page, viewport.hasCategoryRail);

      await expect(categoryTree.getByRole('link', { name: '추적 파라미터 제거, 글 1개' })).toHaveAttribute(
        'aria-current',
        'page',
      );
      await expect(categoryTree.getByRole('link', { name: 'URL 정규화, 글 1개' })).toBeVisible();
      const treeBox = await getBox(categoryTree);
      const longNameText = categoryTree.getByRole('link', { name: longName }).locator('span').first();
      const longNameBox = await getBox(longNameText);
      expect(longNameBox.x + longNameBox.width).toBeLessThanOrEqual(treeBox.x + treeBox.width);
      if (viewport.hasCategoryRail) {
        expect(treeBox.x + treeBox.width).toBeLessThanOrEqual(postColumnBox.x);
      }
      await expectNoHorizontalScroll(page);
    });

    test('줄은 누름 영역을 지키고, 고른 줄은 밝은 표면에 굵은 글자이며, 목록에 그린 채움이 없다', async ({ page }) => {
      await publishMyExtraPosts(page);
      const categoryTree = await showCategoryTree(page, viewport.hasCategoryRail);

      const selectedLink = categoryTree.getByRole('link', { name: '전체, 글 5개' });
      const otherLink = categoryTree.getByRole('link', { name: 'PostgreSQL, 글 2개' });
      for (const categoryLink of [selectedLink, otherLink]) {
        expect((await getBox(categoryLink)).height).toBeGreaterThanOrEqual(viewport.width < 768 ? 44 : 36);
      }
      await expect(selectedLink).toHaveCSS('color', FOREGROUND);
      await expect(selectedLink).toHaveCSS('font-weight', '700');
      await expect(selectedLink).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
      await expect(otherLink).toHaveCSS('color', MUTED_FOREGROUND);

      const greenFilledCount = await categoryTree.evaluate(
        (element, green) =>
          [...element.querySelectorAll('*')].filter((node) => getComputedStyle(node).backgroundColor === green).length,
        BRAND_GREEN,
      );
      expect(greenFilledCount).toBe(0);
    });
  });
}

test('넓은 화면에서는 목록이 글 열 왼쪽 여백에 있고, 글을 내려도 화면에 붙어 있다', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  // 카테고리가 화면 높이보다 많아도 목록 안에서 스크롤해 끝까지 닿는다.
  await publishMyExtraPosts(
    page,
    Array.from({ length: 30 }, (_, topicIndex) => `주제 ${topicIndex + 1}`),
  );
  await expect(getCategorySheetButton(page)).toBeHidden();

  await expect(getCategoryTree(page)).toBeVisible();
  const railBox = await getBox(getCategoryRail(page));
  const panelBox = await getBox(page.getByRole('main'));
  const firstPostBox = await getBox(page.getByRole('tabpanel').getByRole('article').first());
  expect(railBox.x).toBeGreaterThanOrEqual(panelBox.x + 16);
  expect(railBox.x + railBox.width).toBeLessThanOrEqual(firstPostBox.x - 16);

  await page.evaluate(() => window.scrollTo(0, 2000));
  await expect(getCategoryTree(page).getByRole('link', { name: '전체, 글 31개' })).toBeInViewport();

  const lastLink = getCategoryTree(page).getByRole('link').last();
  await lastLink.scrollIntoViewIfNeeded();
  await expect(lastLink).toBeInViewport({ ratio: 1 });
  await expectNoHorizontalScroll(page);
});

test('글이 적고 카테고리가 많아도 목록이 본문 패널 밖으로 삐져나오지 않는다', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { postsPath } = await publishMyExtraPosts(
    page,
    Array.from({ length: 30 }, (_, topicIndex) => `주제 ${topicIndex + 1}`),
  );
  await page.goto(`${postsPath}&category=${encodeURIComponent('주제 1')}`);
  await expect(page.getByRole('tabpanel').getByRole('article')).toHaveCount(1);

  await expect(getCategoryTree(page)).toBeVisible();
  const railBox = await getBox(getCategoryRail(page));
  const panelBox = await getBox(page.getByRole('main'));
  expect(railBox.y + railBox.height).toBeLessThanOrEqual(panelBox.y + panelBox.height);
});

test('1280px에서 사이드바를 접으면 버튼이 왼쪽 목록으로 바뀌고, 다시 펴거나 창을 줄여도 고른 카테고리가 남는다', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const { postsPath } = await publishMyExtraPosts(page);
  await page.goto(`${postsPath}&category=${encodeURIComponent('PostgreSQL/성능')}`);
  await waitForAppReady(page);
  await expect(getCategorySheetButton(page)).toBeVisible();
  await expect(getCategorySheetButton(page)).toHaveAccessibleDescription(/PostgreSQL \/ 성능/);
  await expect(getCategoryTree(page)).toBeHidden();

  await page.keyboard.press('Control+b');
  await expect(getCategoryTree(page)).toBeVisible();
  await expect(getCategorySheetButton(page)).toBeHidden();
  await expect(getCategoryTree(page).getByRole('link', { name: '성능, 글 1개' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expectNoHorizontalScroll(page);

  await page.keyboard.press('Control+b');
  await expect(getCategorySheetButton(page)).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(getCategorySheetButton(page)).toHaveAccessibleDescription(/PostgreSQL \/ 성능/);
  await expect(page.getByRole('tabpanel').getByRole('article')).toHaveCount(1);
  expect(getSelectedCategoryParam(page)).toBe('PostgreSQL/성능');
});

test('왼쪽 목록은 Tab으로 옮겨 Enter로 고른다', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await publishMyExtraPosts(page);

  await getCategoryTree(page).getByRole('link', { name: '전체, 글 5개' }).focus();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  const postgresqlLink = getCategoryTree(page).getByRole('link', { name: 'PostgreSQL, 글 2개' });
  await expect(postgresqlLink).toBeFocused();
  await expect(postgresqlLink).not.toHaveCSS('box-shadow', 'none');
  await page.keyboard.press('Enter');

  await expect.poll(() => getSelectedCategoryParam(page)).toBe('PostgreSQL');
  await expect(postgresqlLink).toBeFocused();
});

test('시트는 키보드로 열어 고를 수 있고, 닫히면 버튼으로 포커스가 돌아온다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await publishMyExtraPosts(page);

  await getCategorySheetButton(page).focus();
  await page.keyboard.press('Enter');
  await expect(getCategorySheet(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(getCategorySheet(page)).toHaveCount(0);
  await expect(getCategorySheetButton(page)).toBeFocused();

  await page.keyboard.press('Enter');
  await getCategoryTree(page).getByRole('link', { name: 'MySQL, 글 1개' }).focus();
  await page.keyboard.press('Enter');
  // MySQL에는 아래 단계가 있어 시트가 열린 채로 이어서 고른다.
  await getCategoryTree(page).getByRole('link', { name: '스키마 변경, 글 1개' }).focus();
  await page.keyboard.press('Enter');

  await expect.poll(() => getSelectedCategoryParam(page)).toBe('MySQL/스키마 변경');
  await expect(getCategorySheet(page)).toHaveCount(0);
  await expect(getCategorySheetButton(page)).toBeFocused();
  await expect(getCategorySheetButton(page)).toHaveAccessibleDescription(/MySQL \/ 스키마 변경/);
});

test('글이 없는 카테고리 주소로 열면 글 열에 안내가 보이고 전체 글로 돌아갈 수 있다', async ({ page }) => {
  const { postsPath } = await publishMyExtraPosts(page, []);
  await page.goto(`${postsPath}&category=Redis`);

  await expect(page.getByText('고른 카테고리에 맞는 글이 없어요')).toBeVisible();
  await page.getByRole('link', { name: '전체 글 보기' }).click();
  await expect(page).toHaveURL(postsPath.split('?')[0]);
  await expect(page.getByRole('link', { name: /^블로그 글/ }).first()).toBeVisible();
});

test('5단계 경로의 마지막 단계는 프로필 글 탭의 5단계 카테고리로 간다', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { postsPath } = await publishMyExtraPosts(page);

  await getBreadcrumbs(page)
    .filter({ hasText: '추적 파라미터 제거' })
    .getByRole('link', { name: '추적 파라미터 제거' })
    .click();

  await expect.poll(() => getSelectedCategoryParam(page)).toBe(DEEP_CATEGORY_PATH);
  await expect(page).toHaveURL(`${postsPath}&category=${encodeURIComponent(DEEP_CATEGORY_PATH)}`);
  await expect(getCategoryTree(page).getByRole('link', { name: '추적 파라미터 제거, 글 1개' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(page.getByRole('link', { name: `블로그 글 ${DEEP_CATEGORY_PATH} 정리` })).toBeVisible();
});
