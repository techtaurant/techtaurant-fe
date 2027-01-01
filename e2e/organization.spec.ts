import { type Browser, type BrowserContext, expect, type Locator, type Page, test } from '@playwright/test';

import { requestApi } from './common/api';
import { waitForAppReady } from './common/app-ready';
import { followOrganization } from './common/follow';
import { getMyUserId, loginAsMember } from './common/member';
import { addOrganizationMember, createOrganization } from './common/organization';
import { publishPost } from './common/post';
import { createSeries } from './common/series';
import { createUniqueName } from './common/unique-name';

// 다크 기본 테마의 본문 글자 #FFFFFF
const FOREGROUND = 'rgb(255, 255, 255)';
// 브랜드 그린 #1ED760
const BRAND_GREEN = 'rgb(30, 215, 96)';
const MIN_TOUCH_TARGET = 44;

const viewports = [
  { name: '데스크톱 1440px', width: 1440, height: 900 },
  { name: '모바일 390px', width: 390, height: 844 },
];

// 글을 PostgreSQL 아래의 두 카테고리와 MySQL에 하나씩 쓴다. 최신순이라 뒤에 쓴 글이 위에 온다.
async function createOrganizationPosts(context: BrowserContext) {
  await loginAsMember(context, createUniqueName('김디비'));
  const organizationId = await createOrganization(context, { name: createUniqueName('길드') });
  const tags = [createUniqueName('태그')];
  const publishIn = async (categoryPath: string, title: string) => {
    const postId = await publishPost(context, { title, content: '본문', tags, organizationId, categoryPath });
    return { title, postId };
  };
  const ddlPost = await publishIn('MySQL', '온라인 DDL이 복제 지연을 만든 날');
  const vacuumPost = await publishIn('PostgreSQL/운영', 'autovacuum이 밤마다 멈춘 이유');
  const asyncIoPost = await publishIn('PostgreSQL/성능', 'PostgreSQL 18 비동기 I/O, 우리 서비스에서 켜 본 결과');
  return { organizationId, ddlPost, vacuumPost, asyncIoPost };
}

function getOrganizationPosts(page: Page) {
  return page.getByRole('list', { name: '조직 글' });
}

function getPostTitles(page: Page) {
  return getOrganizationPosts(page).getByRole('heading', { level: 2 });
}

function getCategoryTree(page: Page) {
  return page.getByRole('navigation', { name: '카테고리', exact: true });
}

function getCategorySheetButton(page: Page) {
  return page.getByRole('button', { name: '카테고리 보기' });
}

async function openCategorySheet(page: Page) {
  const categorySheetButton = getCategorySheetButton(page);
  await expect(categorySheetButton).toBeVisible();
  await categorySheetButton.click();
  const categorySheet = page.getByRole('dialog', { name: '카테고리' });
  await expect(categorySheet).toBeVisible();
  return categorySheet;
}

async function closeCategorySheet(page: Page) {
  await page.getByRole('button', { name: '닫기' }).click();
  await expect(page.getByRole('dialog', { name: '카테고리' })).toHaveCount(0);
}

test.describe('조직 화면의 카테고리 시트 (모바일 390px)', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('카테고리를 고르면 목록이 걸러지고 주소에 남으며, 새로고침해도 유지된다', async ({ context, page }) => {
    const { organizationId, vacuumPost, asyncIoPost } = await createOrganizationPosts(context);
    await page.goto(`/orgs/${organizationId}`);
    await waitForAppReady(page);
    await expect(getPostTitles(page)).toHaveCount(3);
    await expect(getCategoryTree(page)).toHaveCount(0);

    let categorySheet = await openCategorySheet(page);
    await categorySheet.getByRole('link', { name: 'PostgreSQL, 글 2개' }).click();

    await expect(page).toHaveURL(/category=PostgreSQL/);
    await closeCategorySheet(page);
    await expect(getPostTitles(page)).toHaveText([asyncIoPost.title, vacuumPost.title]);

    categorySheet = await openCategorySheet(page);
    await categorySheet.getByRole('link', { name: '운영, 글 1개' }).click();

    await expect.poll(() => new URL(page.url()).searchParams.get('category')).toBe('PostgreSQL/운영');
    await expect(categorySheet).toHaveCount(0);
    await expect(getPostTitles(page)).toHaveText([vacuumPost.title]);

    await page.reload();
    await waitForAppReady(page);
    await expect(getPostTitles(page)).toHaveText([vacuumPost.title]);

    categorySheet = await openCategorySheet(page);
    await expect(categorySheet.getByRole('link', { name: '운영, 글 1개' })).toHaveAttribute('aria-current', 'page');
    await categorySheet.getByRole('link', { name: 'PostgreSQL, 글 2개' }).click();
    await expect.poll(() => new URL(page.url()).searchParams.get('category')).toBe('PostgreSQL');
    await closeCategorySheet(page);
    await expect(getPostTitles(page)).toHaveCount(2);
  });
});

test.describe('조직 화면의 카테고리 옆 목록 (데스크톱 1440px)', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('카테고리를 고르면 목록이 걸러지고 주소에 남으며, 새로고침해도 유지된다', async ({ context, page }) => {
    const { organizationId, vacuumPost, asyncIoPost } = await createOrganizationPosts(context);
    await page.goto(`/orgs/${organizationId}`);
    await waitForAppReady(page);
    await expect(getPostTitles(page)).toHaveCount(3);
    await expect(getCategorySheetButton(page)).toBeHidden();

    const tree = getCategoryTree(page);
    const parent = tree.getByRole('link', { name: 'PostgreSQL, 글 2개' });
    const child = tree.getByRole('link', { name: '운영, 글 1개' });
    await parent.click();
    await expect(page).toHaveURL(/category=PostgreSQL/);
    await expect(getPostTitles(page)).toHaveText([asyncIoPost.title, vacuumPost.title]);

    await child.click();
    await expect.poll(() => new URL(page.url()).searchParams.get('category')).toBe('PostgreSQL/운영');
    await expect(page.getByRole('dialog', { name: '카테고리' })).toHaveCount(0);
    await expect(getPostTitles(page)).toHaveText([vacuumPost.title]);

    await page.reload();
    await waitForAppReady(page);
    await expect(getPostTitles(page)).toHaveText([vacuumPost.title]);
    await expect(child).toHaveAttribute('aria-current', 'page');
    await parent.click();
    await expect.poll(() => new URL(page.url()).searchParams.get('category')).toBe('PostgreSQL');
    await expect(getPostTitles(page)).toHaveText([asyncIoPost.title, vacuumPost.title]);
  });

  test('이 조직으로 발행한 글이 글 탭 맨 위에 보이고 카테고리 글 수에 더해진다', async ({ context, page }) => {
    const { organizationId } = await createOrganizationPosts(context);
    await page.goto(`/orgs/${organizationId}`);
    await expect(getPostTitles(page)).toHaveCount(3);
    await expect(getCategoryTree(page).getByRole('link', { name: 'PostgreSQL, 글 2개' })).toBeVisible();

    const title = '커넥션 풀 크기를 줄여서 빨라진 이야기';
    const tags = [createUniqueName('태그')];
    await publishPost(context, { title, content: '본문', tags, organizationId, categoryPath: 'PostgreSQL/성능' });
    await page.reload();

    await expect(getPostTitles(page)).toHaveCount(4);
    await expect(getPostTitles(page).first()).toHaveText(title);
    await expect(getCategoryTree(page).getByRole('link', { name: 'PostgreSQL, 글 3개' })).toBeVisible();
  });
});

for (const viewport of viewports) {
  test.describe(`조직 화면 머리와 글 탭 (${viewport.name})`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    test('내가 관리자인 조직은 관리자 배지와 가입 요청 탭이 보이고, 아닌 조직은 없다', async ({
      browser,
      context,
      page,
    }) => {
      const { organizationId } = await createMemberList(browser, context, []);
      const other = await createPublicMemberList(browser);
      await page.goto(`/orgs/${organizationId}`);
      await waitForAppReady(page);

      await expect(page.getByTestId('organization-viewer-role')).toHaveText('내 역할 관리자');
      await expect(page.getByRole('tab')).toHaveText(['글', '시리즈', '멤버', '가입 요청']);
      await expect(page.getByRole('button', { name: '팔로우' })).toHaveAttribute('aria-pressed', 'false');

      await page.goto(`/orgs/${other.organizationId}?tab=requests`);
      await waitForAppReady(page);
      await expect(page.getByTestId('organization-viewer-role')).toHaveCount(0);
      await expect(page.getByRole('tab')).toHaveText(['글', '시리즈', '멤버']);
      await expect(page.getByRole('tab', { name: '글' })).toHaveAttribute('aria-selected', 'true');
    });

    test('머리에 24px 굵은 조직 이름, 조직 블로그와 가입 방식, 조직 마크, 팔로워 수, 팔로잉 버튼이 보인다', async ({
      context,
      page,
    }) => {
      const name = createUniqueName('길드');
      await loginAsMember(context, createUniqueName('김디비'));
      const organizationId = await createOrganization(context, { name, isAcceptingJoinRequests: true });
      await followOrganization(context, organizationId);

      await page.goto(`/orgs/${organizationId}`);

      const organizationName = page.getByRole('heading', { level: 1, name });
      await expect(organizationName).toHaveCSS('font-size', '24px');
      await expect(organizationName).toHaveCSS('font-weight', '700');
      await expect(organizationName).toHaveCSS('color', FOREGROUND);
      await expect(page.getByText('조직 블로그 · 가입 요청 받는 중')).toBeVisible();
      await expect(page.getByText('팔로워 1명')).toBeVisible();
      await expect(page.getByTestId('app-shell-content').locator('[data-slot="avatar"]').first()).toHaveText('길');

      const followButton = page.getByRole('button', { name: '팔로잉' });
      await expect(followButton).toHaveAttribute('aria-pressed', 'true');
      const followButtonBox = await followButton.boundingBox();
      expect(followButtonBox?.height).toBeGreaterThanOrEqual(viewport.width < 768 ? 48 : 40);
    });

    test('로그인하지 않아도 조직 이름과 가입 방식이 보인다', async ({ browser, page }) => {
      const name = createUniqueName('길드');
      // 읽는 브라우저에 로그인 쿠키가 남지 않게, 조직은 다른 브라우저에서 만든다.
      const adminContext = await browser.newContext();
      await loginAsMember(adminContext, createUniqueName('김디비'));
      const organizationId = await createOrganization(adminContext, { name, isAcceptingJoinRequests: true });
      await adminContext.close();

      await page.goto(`/orgs/${organizationId}`);

      const organizationName = page.getByRole('heading', { level: 1, name });
      await expect(organizationName).toBeVisible();
      await expect(organizationName).toHaveCSS('font-size', '24px');
      await expect(organizationName).toHaveCSS('font-weight', '700');
      await expect(page.getByText('조직 블로그 · 가입 요청 받는 중')).toBeVisible();
      await expect(page.getByTestId('organization-viewer-role')).toHaveCount(0);
    });

    test('없는 조직 주소는 조직을 찾을 수 없다는 화면을 보인다', { tag: '@no-api' }, async ({ page }) => {
      const response = await page.goto('/orgs/nope');

      expect(response?.status()).toBe(404);
      await expect(page.getByRole('heading', { level: 1, name: '조직을 찾을 수 없어요' })).toBeVisible();
      await expect(page.getByRole('link', { name: '홈으로 가기' })).toHaveAttribute('href', '/');
    });

    test('?tab=posts&category= 딥링크로 들어오면 그 카테고리의 글만 보이고, 글 줄은 글 화면으로 간다', async ({
      context,
      page,
    }) => {
      const { organizationId, ddlPost, vacuumPost, asyncIoPost } = await createOrganizationPosts(context);

      await page.goto(`/orgs/${organizationId}?tab=posts&category=MySQL`);

      await expect(page.getByRole('tab', { name: '글' })).toHaveAttribute('aria-selected', 'true');
      await expect(getPostTitles(page)).toHaveText([ddlPost.title]);
      const postLink = getOrganizationPosts(page).getByRole('link', { name: `블로그 글 ${ddlPost.title}` });
      await expect(postLink).toHaveAttribute('href', `/posts/${ddlPost.postId}`);

      await page.goto(`/orgs/${organizationId}?tab=posts&category=PostgreSQL`);
      await expect(getPostTitles(page)).toHaveText([asyncIoPost.title, vacuumPost.title]);
    });

    test('탭을 누르면 ?tab=이 바뀌고, ?tab= 딥링크로 그 탭이 열린다', async ({ context, page }) => {
      const { organizationId } = await createOrganizationPosts(context);
      await page.goto(`/orgs/${organizationId}?tab=posts&category=PostgreSQL`);

      await waitForAppReady(page);
      await page.getByRole('tab', { name: '시리즈' }).click();

      await expect(page.getByRole('tab', { name: '시리즈' })).toHaveAttribute('aria-selected', 'true');
      const searchParams = new URL(page.url()).searchParams;
      expect(searchParams.get('tab')).toBe('series');
      expect(searchParams.get('category')).toBeNull();

      await page.goto(`/orgs/${organizationId}?tab=members`);
      await expect(page.getByRole('tab', { name: '멤버' })).toHaveAttribute('aria-selected', 'true');
    });

    test('글이 없는 조직과 글이 없는 카테고리는 빈 상태를 보인다', async ({ context, page }) => {
      const { organizationId } = await createOrganizationPosts(context);
      const emptyOrganizationId = await createOrganization(context, {
        name: createUniqueName('길드'),
        isAcceptingJoinRequests: false,
      });

      await page.goto(`/orgs/${emptyOrganizationId}`);
      await expect(page.getByText('조직 블로그 · 초대로만 가입')).toBeVisible();
      await expect(page.getByText('아직 발행한 글이 없어요')).toBeVisible();
      await expect(getCategoryTree(page)).toHaveCount(0);
      await expect(getCategorySheetButton(page)).toHaveCount(0);

      await page.goto(`/orgs/${organizationId}?tab=posts&category=Redis`);
      await expect(page.getByText('고른 카테고리에 맞는 글이 없어요')).toBeVisible();
      await page.getByRole('link', { name: '전체 글 보기' }).click();
      await expect.poll(() => new URL(page.url()).searchParams.get('category')).toBeNull();
      await expect(getPostTitles(page)).toHaveCount(3);
    });

    test('탭은 터치 영역 44px 이상이고, 그린 채움이 없으며, 가로 스크롤이 없다', async ({ context, page }) => {
      // 로그인하지 않으면 헤더의 로그인 버튼이 그린이라, 조직을 만든 사람으로 본다.
      await loginAsMember(context, createUniqueName('김디비'));
      const organizationId = await createOrganization(context, { name: createUniqueName('길드') });

      await page.goto(`/orgs/${organizationId}`);
      await waitForAppReady(page);

      const tabs = page.getByRole('tab');
      await expect(tabs).toHaveText(['글', '시리즈', '멤버', '가입 요청']);
      for (const tab of await tabs.all()) {
        const tabBox = await tab.boundingBox();
        expect(tabBox?.height).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
      }
      const greenFilledCount = await page.evaluate(
        (green) =>
          [...document.querySelectorAll('body *')].filter(
            (element) => getComputedStyle(element).backgroundColor === green,
          ).length,
        BRAND_GREEN,
      );
      expect(greenFilledCount).toBe(0);
      const hasHorizontalScroll = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      expect(hasHorizontalScroll).toBe(false);
    });
  });
}

// 글을 쓴 순서와 시리즈에 담은 순서를 다르게 해, 회차가 담은 순서대로 나오는지 본다.
async function createOrganizationSeries(context: BrowserContext) {
  const creatorName = createUniqueName('김디비');
  await loginAsMember(context, creatorName);
  const organizationId = await createOrganization(context, { name: createUniqueName('길드') });
  const tags = [createUniqueName('태그')];
  const publishEpisode = async (label: string) => {
    const title = createUniqueName(label);
    return { title, postId: await publishPost(context, { title, content: '본문', tags, organizationId }) };
  };
  const thirdEpisode = await publishEpisode('레플리카 승격 연습 기록');
  const firstEpisode = await publishEpisode('커넥션 풀이 새벽마다 바닥난 이유');
  const secondEpisode = await publishEpisode('autovacuum이 밤마다 멈춘 이유');
  const episodes = [firstEpisode, secondEpisode, thirdEpisode];
  const seriesTitle = createUniqueName('운영 DB 일지');
  await createSeries(context, { title: seriesTitle, postIds: episodes.map(({ postId }) => postId), organizationId });
  return { creatorName, organizationId, seriesTitle, episodes };
}

function getSeriesTile(page: Page, seriesTitle: string) {
  return page.getByRole('list', { name: '조직 시리즈' }).getByRole('button', { name: seriesTitle });
}

function getEpisodeItems(page: Page, seriesTitle: string) {
  return page
    .getByRole('region', { name: seriesTitle })
    .getByRole('list', { name: `${seriesTitle} 회차` })
    .getByRole('listitem');
}

for (const viewport of viewports) {
  test.describe(`조직 시리즈 탭 (${viewport.name})`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    test('시리즈 탭에서 정사각 hue 타일을 누르면 시드 순서의 회차 목록이 펼쳐지고, 발행 회차는 글 화면으로 간다', async ({
      context,
      page,
    }) => {
      const { creatorName, organizationId, seriesTitle, episodes } = await createOrganizationSeries(context);
      await page.goto(`/orgs/${organizationId}`);
      await waitForAppReady(page);
      await page.getByRole('tab', { name: '시리즈' }).click();
      await expect.poll(() => new URL(page.url()).searchParams.get('tab')).toBe('series');

      const seriesTile = getSeriesTile(page, seriesTitle);
      await expect(seriesTile).toContainText('3편');
      await expect(seriesTile).toHaveAttribute('aria-expanded', 'false');
      const coverBox = await seriesTile.locator('.aspect-square').boundingBox();
      expect(coverBox?.width).toBeGreaterThan(0);
      expect(Math.abs((coverBox?.width ?? 0) - (coverBox?.height ?? -1))).toBeLessThanOrEqual(1);

      await seriesTile.click();

      await expect(seriesTile).toHaveAttribute('aria-expanded', 'true');
      const seriesPanel = page.getByRole('region', { name: seriesTitle });
      await expect(seriesPanel).toContainText(`${creatorName} 님이 만든 시리즈 · 3편`);
      await expect(getEpisodeItems(page, seriesTitle)).toHaveCount(episodes.length);
      for (const [episodeIndex, { title }] of episodes.entries()) {
        await expect(getEpisodeItems(page, seriesTitle).nth(episodeIndex)).toContainText(`${episodeIndex + 1}${title}`);
      }

      const [, secondEpisode] = episodes;
      const episodeLink = seriesPanel.getByRole('link', { name: secondEpisode.title });
      await expect(episodeLink).toHaveAttribute('href', `/posts/${secondEpisode.postId}`);
      await episodeLink.click();
      await expect(page).toHaveURL(`/posts/${secondEpisode.postId}`);
      await expect(page.getByRole('heading', { level: 1, name: secondEpisode.title })).toBeVisible();
    });

    test('키보드로 타일을 펼치고 접으며 aria-expanded가 따라 바뀐다', async ({ context, page }) => {
      const { organizationId, seriesTitle } = await createOrganizationSeries(context);
      await page.goto(`/orgs/${organizationId}?tab=series`);
      await waitForAppReady(page);

      const seriesTile = getSeriesTile(page, seriesTitle);
      await seriesTile.focus();
      await page.keyboard.press('Enter');
      await expect(seriesTile).toHaveAttribute('aria-expanded', 'true');
      await expect(page.getByRole('region', { name: seriesTitle })).toBeVisible();

      await page.keyboard.press('Space');
      await expect(seriesTile).toHaveAttribute('aria-expanded', 'false');
      await expect(page.getByRole('region', { name: seriesTitle })).toHaveCount(0);
    });

    test('타일과 회차 줄은 터치 영역 44px 이상이고, 마지막 회차가 하단 탭에 가리지 않으며, 그린 채움과 가로 스크롤이 없다', async ({
      context,
      page,
    }) => {
      const { organizationId, seriesTitle, episodes } = await createOrganizationSeries(context);
      await page.goto(`/orgs/${organizationId}?tab=series`);
      await waitForAppReady(page);
      const seriesTile = getSeriesTile(page, seriesTitle);
      await seriesTile.click();
      await expect(getEpisodeItems(page, seriesTitle)).toHaveCount(episodes.length);

      const tileBox = await seriesTile.boundingBox();
      expect(tileBox?.height).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
      for (const episodeItem of await getEpisodeItems(page, seriesTitle).all()) {
        const episodeBox = await episodeItem.boundingBox();
        expect(episodeBox?.height).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
      }

      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      const lastEpisodeBox = await getEpisodeItems(page, seriesTitle).last().boundingBox();
      if (viewport.width < 768) {
        const tabBarBox = await page.getByRole('navigation', { name: '하단 메뉴' }).boundingBox();
        expect((lastEpisodeBox?.y ?? 0) + (lastEpisodeBox?.height ?? 0)).toBeLessThanOrEqual(tabBarBox?.y ?? 0);
      }

      // 머리의 가입 요청 버튼은 화면의 주 행동이라 그린이므로 탭 내용 안에서만 센다.
      const greenFilledCount = await page.evaluate(
        (green) =>
          [...document.querySelectorAll('[role="tabpanel"] *')].filter(
            (element) => getComputedStyle(element).backgroundColor === green,
          ).length,
        BRAND_GREEN,
      );
      expect(greenFilledCount).toBe(0);
      const hasHorizontalScroll = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      expect(hasHorizontalScroll).toBe(false);
    });

    test('시리즈가 없는 조직은 빈 상태를 보인다', async ({ context, page }) => {
      await loginAsMember(context, createUniqueName('김디비'));
      const organizationId = await createOrganization(context, { name: createUniqueName('길드') });

      await page.goto(`/orgs/${organizationId}?tab=series`);

      await expect(page.getByRole('tab', { name: '시리즈' })).toHaveAttribute('aria-selected', 'true');
      await expect(page.getByText('아직 시리즈가 없어요')).toBeVisible();
      await expect(page.getByRole('list', { name: '조직 시리즈' })).toHaveCount(0);
    });
  });
}

// 서버가 읽지 않아도 브라우저가 곧 읽어 화면으로는 구분되지 않으므로, 서버가 보낸 HTML을 본다.
test('조직 글의 첫 쪽은 글 탭으로 열 때만 서버가 HTML에 담아 보낸다', async ({ context }) => {
  await loginAsMember(context, createUniqueName('김디비'));
  const organizationName = createUniqueName('길드');
  const organizationId = await createOrganization(context, { name: organizationName });
  const title = createUniqueName('첫 글');
  await publishPost(context, { title, content: '본문', tags: [createUniqueName('태그')], organizationId });

  const postsTabResponse = await context.request.get(`/orgs/${organizationId}`);
  expect(await postsTabResponse.text()).toContain(title);

  const seriesTabResponse = await context.request.get(`/orgs/${organizationId}?tab=series`);
  const seriesTabHtml = await seriesTabResponse.text();
  expect(seriesTabHtml).toContain(organizationName);
  expect(seriesTabHtml).not.toContain(title);
});

async function loginForMemberList(context: BrowserContext, label: string) {
  await loginAsMember(context, createUniqueName(label));
  return requestApi<{ id: string; name: string; handle: string }>(context, 'GET', '/api/users/me');
}

async function createMemberList(browser: Browser, adminContext: BrowserContext, labels: string[]) {
  const admin = await loginForMemberList(adminContext, '김디비');
  const organizationId = await createOrganization(adminContext, { name: createUniqueName('길드') });
  const members = [];
  for (const label of labels) {
    const memberContext = await browser.newContext();
    try {
      members.push(await loginForMemberList(memberContext, label));
      await addOrganizationMember(adminContext, memberContext, organizationId);
    } finally {
      await memberContext.close();
    }
  }
  return { organizationId, admin, members };
}

async function createPublicMemberList(browser: Browser) {
  const admin = await browser.newContext();
  try {
    return await createMemberList(browser, admin, ['데브옵스 리', '코틀린김']);
  } finally {
    await admin.close();
  }
}

function getMemberItems(page: Page) {
  return page.getByRole('list', { name: '조직 멤버' }).getByRole('listitem');
}

for (const viewport of viewports) {
  test.describe(`조직 멤버 탭 (${viewport.name})`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    test('멤버 탭을 누르면 관리자를 먼저, 아바타와 이름, 역할 배지, 핸들로 보이고 줄을 누르면 프로필로 간다', async ({
      browser,
      page,
    }) => {
      const { organizationId, admin, members } = await createPublicMemberList(browser);
      await page.goto(`/orgs/${organizationId}`);
      await waitForAppReady(page);
      await page.getByRole('tab', { name: '멤버' }).click();
      await expect.poll(() => new URL(page.url()).searchParams.get('tab')).toBe('members');

      await expect(getMemberItems(page)).toHaveCount(3);
      await expect(getMemberItems(page).nth(0)).toContainText(`${admin.name}역할 관리자@${admin.handle}`);
      await expect(getMemberItems(page).nth(1)).toContainText(`${members[0].name}역할 멤버@${members[0].handle}`);
      await expect(getMemberItems(page).nth(2)).toContainText(`${members[1].name}역할 멤버@${members[1].handle}`);

      const memberLink = getMemberItems(page).nth(1).getByRole('link');
      await expect(memberLink).toHaveAttribute('href', `/users/${members[0].id}`);
      await memberLink.click();
      await expect(page).toHaveURL(`/users/${members[0].id}`);
    });

    test('관리자 배지만 테두리가 있고, 내 줄은 나 배지와 올린 표면으로 강조된다', async ({
      browser,
      context,
      page,
    }) => {
      const { organizationId, admin } = await createMemberList(browser, context, ['데브옵스 리']);
      await page.goto(`/orgs/${organizationId}?tab=members`);
      await waitForAppReady(page);

      const roleBadges = page.getByTestId('organization-member-role');
      await expect(roleBadges).toHaveText(['역할 관리자', '역할 멤버']);
      const roleBadgeBorders = await roleBadges.evaluateAll((badges) =>
        badges.map((badge) => getComputedStyle(badge).borderTopColor),
      );
      expect(roleBadgeBorders[0]).toBe(FOREGROUND);
      expect(roleBadgeBorders[1]).toBe('rgba(0, 0, 0, 0)');

      const myLink = getMemberItems(page).nth(0).getByRole('link');
      const otherLink = getMemberItems(page).nth(1).getByRole('link');
      await expect(myLink).toContainText(`${admin.name}나역할 관리자`);
      await expect(myLink.locator('[data-slot="badge"]', { hasText: /^나$/ })).toHaveCount(1);
      await expect(otherLink.locator('[data-slot="badge"]', { hasText: /^나$/ })).toHaveCount(0);
      const myBackground = await myLink.evaluate((element) => getComputedStyle(element).backgroundColor);
      const otherBackground = await otherLink.evaluate((element) => getComputedStyle(element).backgroundColor);
      expect(myBackground).not.toBe(otherBackground);
      await expect(myLink).toHaveAttribute('href', `/users/${admin.id}`);
    });

    test('멤버 줄은 터치 영역 44px 이상이고, 마지막 줄이 하단 탭에 가리지 않으며, 그린 채움과 가로 스크롤이 없다', async ({
      browser,
      page,
    }) => {
      const { organizationId } = await createPublicMemberList(browser);
      await page.goto(`/orgs/${organizationId}?tab=members`);
      await waitForAppReady(page);

      await expect(getMemberItems(page)).toHaveCount(3);
      for (const memberItem of await getMemberItems(page).all()) {
        const memberBox = await memberItem.getByRole('link').boundingBox();
        expect(memberBox?.height).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
      }

      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      const lastMemberBox = await getMemberItems(page).last().boundingBox();
      if (viewport.width < 768) {
        const tabBarBox = await page.getByRole('navigation', { name: '하단 메뉴' }).boundingBox();
        expect((lastMemberBox?.y ?? 0) + (lastMemberBox?.height ?? 0)).toBeLessThanOrEqual(tabBarBox?.y ?? 0);
      }

      // 머리의 가입 요청 버튼(S7-04)은 화면의 주 행동이라 그린이므로 탭 내용 안에서만 센다.
      const greenFilledCount = await page.evaluate(
        (green) =>
          [...document.querySelectorAll('[role="tabpanel"] *')].filter(
            (element) => getComputedStyle(element).backgroundColor === green,
          ).length,
        BRAND_GREEN,
      );
      expect(greenFilledCount).toBe(0);
      const hasHorizontalScroll = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      expect(hasHorizontalScroll).toBe(false);
    });
  });
}

async function getBox(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error('화면에 보이지 않는 요소의 위치는 잴 수 없다.');
  return box;
}

function getOwnerHeader(page: Page) {
  return page.locator('header', { has: page.getByRole('heading', { level: 1 }) });
}

// 조직 화면과 프로필 화면이 함께 지키는 기준선이다. 높이는 소개 글 길이에 따라 달라지므로 열(x, 너비)과 머리 첫 줄만 비교한다.
async function measureOwnerPage(page: Page) {
  const header = getOwnerHeader(page);
  const toColumn = ({ x, width }: { x: number; width: number }) => ({ x, width });
  const tabBox = await getBox(page.getByRole('tab').first());
  const heading = header.getByRole('heading', { level: 1 });
  const headingBox = await getBox(heading);
  return {
    header: toColumn(await getBox(header)),
    heading: {
      x: headingBox.x,
      y: headingBox.y,
      fontSize: await heading.evaluate((element) => getComputedStyle(element).fontSize),
    },
    // 소속 조직의 아이콘도 아바타라 이름과 같은 줄에 있는 화면 주인만 잰다.
    avatar: await getBox(header.locator(':scope > div:has(h1) > [data-slot="avatar"]')),
    tabList: toColumn(await getBox(page.getByRole('tablist'))),
    tabHeight: tabBox.height,
    firstPostRow: toColumn(await getBox(page.getByRole('tabpanel').getByRole('article').first())),
  };
}

async function openProfileWithCategory(context: BrowserContext, page: Page) {
  const { organizationId } = await createOrganizationPosts(context);
  await publishPost(context, {
    title: '개인 글',
    content: '본문',
    tags: [createUniqueName('태그')],
    categoryPath: '개발',
  });
  await page.goto(`/users/${await getMyUserId(context)}?tab=posts`);
  await waitForAppReady(page);
  return organizationId;
}

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 1024, height: 768 },
  { width: 390, height: 844 },
]) {
  test(`조직 화면의 열, 이름, 아바타, 탭, 글 줄은 프로필과 같은 자리에 있다 (${viewport.width}px)`, async ({
    browser,
    context,
    page,
  }) => {
    await page.setViewportSize(viewport);
    const organizationId = await openProfileWithCategory(context, page);
    const myProfile = await measureOwnerPage(page);
    const admin = await browser.newContext();
    const other = await createOrganizationPosts(admin);
    await admin.close();
    for (const id of [organizationId, other.organizationId]) {
      await page.goto(`/orgs/${id}`);
      await waitForAppReady(page);
      expect(await measureOwnerPage(page)).toEqual(myProfile);
    }
  });
}

test('조직 글 탭의 카테고리 목록은 넓은 화면에서 프로필과 같은 왼쪽 여백에 있다', async ({ context, page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const organizationId = await openProfileWithCategory(context, page);
  // 로딩 뼈대에도 같은 자리의 열이 있고 실제 화면으로 바뀌는 순간에는 둘이 함께 있으므로, 카테고리 목록이 보이는 열만 잰다.
  const categoryRail = page.getByTestId('category-rail').filter({ has: getCategoryTree(page) });
  const profileRailBox = await getBox(categoryRail);
  await page.goto(`/orgs/${organizationId}`);
  const organizationRailBox = await getBox(categoryRail);

  expect({ x: organizationRailBox.x, width: organizationRailBox.width }).toEqual({
    x: profileRailBox.x,
    width: profileRailBox.width,
  });
  const tabName = '시리즈';
  await page.getByRole('tab', { name: tabName }).click();
  await expect(page.getByRole('tab', { name: tabName })).toHaveAttribute('aria-selected', 'true');
  await expect(getCategoryTree(page)).toHaveCount(0);
});
