import { type BrowserContext, expect, type Page, test } from '@playwright/test';

import { loginAsMember } from './common/member';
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
