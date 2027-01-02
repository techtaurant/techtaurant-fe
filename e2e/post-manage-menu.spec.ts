import { expect, type Page, test } from '@playwright/test';

import { waitForAppReady } from './common/app-ready';
import { getMyUserId, loginAsMember } from './common/member';
import { publishPost } from './common/post';
import { createUniqueName } from './common/unique-name';

function createNewPost() {
  return { title: createUniqueName('지울 글'), content: '지우기 전의 본문', tags: [createUniqueName('e2e')] };
}

function getPostArticle(page: Page) {
  return page.getByTestId('app-shell-content').locator('article[aria-labelledby="post-title"]');
}

function getManageButton(page: Page) {
  return getPostArticle(page).getByRole('button', { name: '글 관리' });
}

async function openManageMenu(page: Page) {
  await getManageButton(page).click();
  return page.getByRole('menu');
}

test.describe('글 관리 메뉴', () => {
  test('일반 사용자에게는 글 관리 버튼이 없다', async ({ browser, context, page }) => {
    // 읽는 사람이 작성자가 아니게, 글은 다른 브라우저에서 발행한다.
    const authorContext = await browser.newContext();
    await loginAsMember(authorContext, createUniqueName('김디비'));
    const postId = await publishPost(authorContext, createNewPost());
    await authorContext.close();
    await loginAsMember(context, createUniqueName('박자바'));

    await page.goto(`/posts/${postId}`);
    await waitForAppReady(page);

    await expect(getPostArticle(page).getByRole('button', { name: '공유' })).toBeVisible();
    await expect(getManageButton(page)).toHaveCount(0);
  });

  test('작성자가 확인 다이얼로그에서 제목을 보고 지우면 삭제된 글 상태가 되고 새로 고쳐도 유지된다', async ({
    context,
    page,
  }) => {
    await loginAsMember(context, createUniqueName('김디비'));
    const otherPost = { ...createNewPost(), title: createUniqueName('남는 글') };
    await publishPost(context, otherPost);
    const post = createNewPost();
    const postId = await publishPost(context, post);
    const postInList = page.getByRole('link', { name: post.title });
    const deletedPostHeading = page.getByRole('heading', { level: 1, name: '삭제된 글이에요' });
    const authorPostsUrl = `/posts?authorId=${await getMyUserId(context)}`;
    await page.goto(authorPostsUrl);
    await waitForAppReady(page);
    await postInList.first().click();
    await expect(getPostArticle(page).getByText(post.content)).toBeVisible();

    const manageMenu = await openManageMenu(page);
    await manageMenu.getByRole('menuitem', { name: '글 삭제' }).click();
    const deleteDialog = page.getByRole('alertdialog', { name: '이 글을 삭제할까요?' });
    await expect(deleteDialog.getByTestId('delete-post-title')).toHaveText(post.title);
    await deleteDialog.getByRole('button', { name: '삭제' }).click();

    await expect(page.getByText('글을 삭제했어요')).toBeVisible();
    await expect(deletedPostHeading).toBeVisible();
    await expect(getPostArticle(page)).toHaveCount(0);
    expect(new URL(page.url()).pathname).toBe(`/posts/${postId}`);

    await page.goBack();
    await expect(page).toHaveURL(authorPostsUrl);
    await expect(page.getByRole('link', { name: otherPost.title }).first()).toBeVisible();
    await expect(postInList).toHaveCount(0);
    await page.goForward();
    await expect(deletedPostHeading).toBeVisible();

    await page.reload();
    await expect(deletedPostHeading).toBeVisible();
    await expect(page.getByRole('link', { name: '홈으로 가기' })).toHaveAttribute('href', '/');
  });

  test('취소하면 다이얼로그만 닫히고 글이 남는다', async ({ context, page }) => {
    await loginAsMember(context, createUniqueName('김디비'));
    const post = createNewPost();
    const postId = await publishPost(context, post);
    await page.goto(`/posts/${postId}`);
    await waitForAppReady(page);

    const manageMenu = await openManageMenu(page);
    await manageMenu.getByRole('menuitem', { name: '글 삭제' }).click();
    const deleteDialog = page.getByRole('alertdialog', { name: '이 글을 삭제할까요?' });
    await expect(deleteDialog.getByTestId('delete-post-title')).toHaveText(post.title);
    await deleteDialog.getByRole('button', { name: '취소' }).click();

    await expect(page.getByRole('alertdialog')).toBeHidden();
    await expect(getManageButton(page)).toBeFocused();
    await page.reload();
    await expect(getPostArticle(page).getByText(post.content)).toBeVisible();
  });
});

test.describe('390px 글 관리 메뉴', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('글 관리 버튼은 40px 원형이고, 연 메뉴와 확인 다이얼로그가 화면 안에 들어온다', async ({ context, page }) => {
    await loginAsMember(context, createUniqueName('김디비'));
    const postId = await publishPost(context, createNewPost());
    await page.goto(`/posts/${postId}`);
    await waitForAppReady(page);

    const manageButtonBox = (await getManageButton(page).boundingBox())!;
    expect(Math.round(manageButtonBox.width)).toBe(40);
    expect(Math.round(manageButtonBox.height)).toBe(40);

    // 메뉴는 살짝 커지며 열리므로 크기를 잴 때 열림 움직임이 끝날 때까지 기다린다.
    const manageMenu = await openManageMenu(page);
    await expect(manageMenu.getByRole('menuitem')).toHaveCount(3);
    for (const menuItem of await manageMenu.getByRole('menuitem').all()) {
      await expect.poll(async () => (await menuItem.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    const menuBox = (await manageMenu.boundingBox())!;
    expect(menuBox.x).toBeGreaterThanOrEqual(0);
    expect(menuBox.x + menuBox.width).toBeLessThanOrEqual(390);

    await manageMenu.getByRole('menuitem', { name: '글 삭제' }).click();
    const deleteDialog = page.getByRole('alertdialog');
    await expect.poll(async () => (await deleteDialog.boundingBox())!.x).toBeGreaterThanOrEqual(0);
    const dialogBox = (await deleteDialog.boundingBox())!;
    expect(dialogBox.x + dialogBox.width).toBeLessThanOrEqual(390);
  });
});
