import { type BrowserContext, expect, type Page, test } from '@playwright/test';

import { getMyUserId, loginAsMember } from './common/member';
import { createOrganization } from './common/organization';
import { publishPost } from './common/post';
import { createUniqueName } from './common/unique-name';

async function publishPersonalPost(context: BrowserContext) {
  await loginAsMember(context, createUniqueName('김디비'));
  const title = createUniqueName('썸네일이 있는 글');
  const postId = await publishPost(context, { title, content: '본문 문단이에요.', tags: [createUniqueName('e2e')] });
  return { postId, title };
}

function getCover(page: Page) {
  return page.getByTestId('post-cover');
}

test.describe('글 썸네일', () => {
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 768, height: 1024 },
    { width: 1440, height: 900 },
  ]) {
    test(`${viewport.width}px: 글 맨 위를 본문 패널 너비로 가로로 채우고, 글 카드와 같은 색이며 제목을 가리지 않는다`, async ({
      context,
      page,
    }) => {
      await page.setViewportSize(viewport);
      const { postId, title } = await publishPersonalPost(context);
      await page.goto(`/posts/${postId}`);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
      await expect(getCover(page)).toBeVisible();

      // 화면이 그려진 뒤에 본문 영역의 너비가 바뀔 수 있으므로 자리를 잡을 때까지 다시 잰다.
      await expect(async () => {
        const coverBox = (await getCover(page).boundingBox())!;
        const articleBox = (await page.locator('article[aria-labelledby="post-title"]').boundingBox())!;
        const postAreaBox = (await getCover(page).locator('..').boundingBox())!;
        const titleBox = (await page.getByRole('heading', { level: 1 }).boundingBox())!;
        expect(coverBox).toMatchObject({ x: postAreaBox.x, y: postAreaBox.y, width: postAreaBox.width });
        expect(coverBox.x).toBe(articleBox.x);
        expect(coverBox.y + coverBox.height).toBe(articleBox.y);
        expect(titleBox.y).toBeGreaterThan(coverBox.y + coverBox.height);
        const panelBox = (await page.getByTestId('app-shell-content').boundingBox())!;
        expect(coverBox).toMatchObject({ x: panelBox.x, width: panelBox.width });
      }).toPass({ timeout: 10_000 });
      await expect(getCover(page)).toHaveCSS('background-image', /linear-gradient/);
    });
  }

  test('이 브라우저에서 발행한 개인 글에도 썸네일이 보인다', async ({ context, page }) => {
    const { postId, title } = await publishPersonalPost(context);
    await page.goto(`/posts/${postId}`);

    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
    await expect(getCover(page).getByText('김', { exact: true })).toBeVisible();
  });
});

const postListScreens = [
  {
    screenName: '프로필 글 탭',
    getPath: ({ userId }: { userId: string }) => `/users/${userId}?tab=posts`,
  },
  {
    screenName: '조직 글 탭',
    getPath: ({ organizationId }: { organizationId: string }) => `/orgs/${organizationId}`,
  },
].flatMap((screen) => [
  { ...screen, viewport: { width: 390, height: 844 } },
  { ...screen, viewport: { width: 1440, height: 900 } },
]);

test.describe('글 목록 썸네일', () => {
  for (const { screenName, getPath, viewport } of postListScreens) {
    test(`${viewport.width}px ${screenName}: 글 행 왼쪽에 글 화면 썸네일과 같은 소유자 글자의 썸네일이 글 블록과 같은 높이로 있고, 누르면 그 글로 간다`, async ({
      context,
      page,
    }) => {
      await page.setViewportSize(viewport);
      await loginAsMember(context, createUniqueName('김디비'));
      const organizationId = await createOrganization(context, { name: createUniqueName('길드') });
      const title = createUniqueName('조직이 발행한 글');
      const postId = await publishPost(context, {
        title,
        content: '본문 문단이에요.',
        tags: [createUniqueName('e2e')],
        organizationId,
        categoryPath: 'PostgreSQL/성능',
      });
      await page.goto(getPath({ userId: await getMyUserId(context), organizationId }));

      const postLink = page.getByRole('link', { name: `블로그 글 ${title}` });
      const postRow = page.getByRole('article').filter({ has: postLink });
      const thumbnail = postRow.getByTestId('post-thumbnail');
      await expect(thumbnail).toHaveText('길');
      await thumbnail.scrollIntoViewIfNeeded();

      // 화면이 그려진 뒤에 본문 영역의 너비가 바뀔 수 있으므로 자리를 잡을 때까지 다시 잰다.
      await expect(async () => {
        const thumbnailBox = (await thumbnail.boundingBox())!;
        const rowBox = (await postRow.boundingBox())!;
        expect(thumbnailBox.width).toBe(viewport.width < 768 ? 112 : 176);
        expect(thumbnailBox.x).toBeGreaterThanOrEqual(rowBox.x);
        expect(thumbnailBox.x + thumbnailBox.width).toBeLessThan(rowBox.x + rowBox.width / 2);

        const textBlockBox = (await thumbnail.locator('xpath=following-sibling::*[1]').boundingBox())!;
        const thumbnailBottom = thumbnailBox.y + thumbnailBox.height;
        const textBlockBottom = textBlockBox.y + textBlockBox.height;
        expect(Math.abs(thumbnailBox.y - textBlockBox.y)).toBeLessThanOrEqual(1);
        expect(Math.abs(thumbnailBottom - textBlockBottom)).toBeLessThanOrEqual(1);
      }).toPass({ timeout: 10_000 });
      const isWiderThanScreen = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(isWiderThanScreen).toBe(false);

      // 제목 링크가 행 전체를 덮으므로, 사람이 누르듯 썸네일 자리를 누른다.
      const thumbnailBox = (await thumbnail.boundingBox())!;
      await page.mouse.click(thumbnailBox.x + thumbnailBox.width / 2, thumbnailBox.y + thumbnailBox.height / 2);
      await expect(page).toHaveURL(`/posts/${postId}`);
      await expect(getCover(page).getByText('길', { exact: true })).toBeVisible();
    });
  }
});
