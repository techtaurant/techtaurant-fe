import { expect, type Page, test } from '@playwright/test';

import { waitForAppReady } from './common/app-ready';
import { loginAsMember } from './common/member';
import { publishPost } from './common/post';
import { createUniqueName } from './common/unique-name';

function createNewPost() {
  return {
    title: createUniqueName('처음 쓴 글'),
    content: createUniqueName('누구나 읽을 수 있는 본문'),
    // 처음 쓰는 태그를 두 테스트가 함께 만들면 한쪽의 발행이 실패하므로, 태그도 겹치지 않게 한다.
    tags: [createUniqueName('e2e')],
  };
}

async function expectPostToBeReadable(page: Page, post: { title: string; content: string }) {
  await expect(page.getByRole('heading', { level: 1, name: post.title })).toBeVisible();
  await expect(page.getByRole('article').getByText(post.content)).toBeVisible();
}

test('방금 발행한 글을 열면 제목과 본문이 보인다', async ({ context, page }) => {
  const newPost = createNewPost();
  await loginAsMember(context, createUniqueName('김디비'));
  const postId = await publishPost(context, newPost);

  await page.goto(`/posts/${postId}`);
  await waitForAppReady(page);

  await expectPostToBeReadable(page, newPost);
});

test.describe('자바스크립트가 꺼진 브라우저', () => {
  test.use({ javaScriptEnabled: false });

  test('자바스크립트가 꺼져 있어도 공개 글의 제목과 본문이 보인다', async ({ browser, page }) => {
    const newPost = createNewPost();
    // 읽는 브라우저에 로그인 쿠키가 남지 않게, 글은 다른 브라우저에서 발행한다.
    const authorContext = await browser.newContext();
    await loginAsMember(authorContext, createUniqueName('김디비'));
    const postId = await publishPost(authorContext, newPost);
    await authorContext.close();

    await page.goto(`/posts/${postId}`);

    await expectPostToBeReadable(page, newPost);
  });
});
