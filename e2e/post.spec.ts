import { type Browser, expect, type Locator, test } from '@playwright/test';

import { waitForAppReady } from './common/app-ready';
import { loginAsMember } from './common/member';
import { deletePost, publishPost } from './common/post';
import { createUniqueName } from './common/unique-name';

const BRAND_GREEN = 'rgb(30, 215, 96)';

async function countGreenFilledElements(container: Locator) {
  return container.evaluate(
    (element, green) =>
      [element, ...element.querySelectorAll('*')].filter((node) => getComputedStyle(node).backgroundColor === green)
        .length,
    BRAND_GREEN,
  );
}

// 읽는 사람이 주인이 아니게, 글은 다른 브라우저에서 발행한다.
async function publishPrivatePostOfAnotherMember(browser: Browser) {
  const authorContext = await browser.newContext();
  await loginAsMember(authorContext, createUniqueName('김디비'));
  const postId = await publishPost(authorContext, {
    title: createUniqueName('혼자 보는 글'),
    content: '아직 아무에게도 보이지 않는 본문',
    tags: [createUniqueName('e2e')],
    status: 'PRIVATE',
  });
  await authorContext.close();
  return postId;
}

test.describe('블로그 글 화면', () => {
  test('이 브라우저에서 발행한 글을 주소로 열고, 새로고침해도 열린다', async ({ context, page }) => {
    await loginAsMember(context, createUniqueName('김디비'));
    const title = createUniqueName('WAL 크기로 복제 지연 알람 걸기');
    const postId = await publishPost(context, {
      title,
      content: '## 기준\n\n지연은 WAL 크기로 봐요.\n\n~~~sql\nSELECT pg_current_wal_lsn();\n~~~\n',
      tags: [createUniqueName('e2e')],
    });
    const content = page.getByTestId('app-shell-content');
    const expectPostToBeOpen = async () => {
      await expect(content.getByRole('heading', { level: 1 })).toHaveText(title);
      await expect(content.getByText('지연은 WAL 크기로 봐요.')).toBeVisible();
      await expect(content.getByText('SELECT pg_current_wal_lsn();')).toBeVisible();
    };

    await page.goto(`/posts/${postId}`);
    await waitForAppReady(page);
    await expectPostToBeOpen();

    await page.reload();
    await waitForAppReady(page);
    await expectPostToBeOpen();
  });

  test('제목 아래의 "글 반응" 줄에는 추천, 점수, 비추천, 공유, 글 관리만 있다', async ({ context, page }) => {
    await loginAsMember(context, createUniqueName('김디비'));
    const postId = await publishPost(context, {
      title: createUniqueName('반응을 보는 글'),
      content: '반응 줄 아래의 본문',
      tags: [createUniqueName('e2e')],
    });

    await page.goto(`/posts/${postId}`);
    await waitForAppReady(page);

    const postReactions = page.getByRole('group', { name: '글 반응' });
    await expect(postReactions.getByRole('button')).toHaveCount(4);
    for (const name of ['추천', '비추천', '공유', '글 관리']) {
      const button = postReactions.getByRole('button', { name, exact: true });
      await expect(button).toBeVisible();
      expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(40);
    }
    await expect(postReactions.getByTestId('vote-score')).toHaveText('0');
    // 조회수, 댓글 수, 읽음 표시의 글자가 없으면 줄의 글자는 점수뿐이다.
    await expect(postReactions).toHaveText('0');
  });

  test('추천을 누르면 그린으로 켜지고 점수가 1 오르며, 새로고침해도 대표 메시지의 추천으로 남는다', async ({
    context,
    page,
  }) => {
    await loginAsMember(context, createUniqueName('김디비'));
    const postId = await publishPost(context, {
      title: createUniqueName('추천할 글'),
      content: '추천을 기다리는 본문',
      tags: [createUniqueName('e2e')],
    });
    await page.goto(`/posts/${postId}`);
    await waitForAppReady(page);

    const postReactions = page.getByRole('group', { name: '글 반응' });
    const upvoteToggle = postReactions.getByRole('button', { name: '추천', exact: true });
    const voteScore = postReactions.getByTestId('vote-score');
    await expect(voteScore).toHaveText('0');
    await upvoteToggle.click();

    await expect(upvoteToggle).toHaveAttribute('aria-pressed', 'true');
    await expect(upvoteToggle).toHaveCSS('color', BRAND_GREEN);
    await expect(voteScore).toHaveText('1');

    await page.reload();
    await waitForAppReady(page);
    await expect(upvoteToggle).toHaveAttribute('aria-pressed', 'true');
    await expect(voteScore).toHaveText('1');
  });

  test('없는 글은 찾을 수 없다는 빈 상태와 홈으로 가는 주 버튼 하나를 보인다', async ({ page }) => {
    const response = await page.goto('/posts/missing-post');
    await waitForAppReady(page);
    const content = page.getByTestId('app-shell-content');

    expect(response?.status()).toBe(404);
    await expect(content.getByRole('heading', { level: 1 })).toHaveText('글을 찾을 수 없어요');
    expect(await countGreenFilledElements(content)).toBe(1);

    await content.getByRole('link', { name: '홈으로 가기' }).click();
    // 홈 화면이 생기기 전까지 홈 주소는 글 목록으로 넘어간다.
    await expect(page).toHaveURL(({ pathname }) => ['/', '/posts'].includes(pathname));
  });

  test('지운 글의 주소를 열면 삭제된 글이라고 알린다', async ({ context, page }) => {
    await loginAsMember(context, createUniqueName('김디비'));
    const postId = await publishPost(context, {
      title: createUniqueName('곧 지울 글'),
      content: '지우기 전까지만 읽을 수 있는 본문',
      tags: [createUniqueName('e2e')],
    });
    await deletePost(context, postId);

    await page.goto(`/posts/${postId}`);
    await waitForAppReady(page);

    const content = page.getByTestId('app-shell-content');
    await expect(content.getByRole('heading', { level: 1 })).toHaveText('삭제된 글이에요');
    await expect(content.getByRole('link', { name: '홈으로 가기' })).toBeVisible();
  });

  test('남의 비공개 글은 없는 글과 HTTP 상태, 제목, 화면이 같다', async ({ browser, context, page }) => {
    const privatePostId = await publishPrivatePostOfAnotherMember(browser);
    await loginAsMember(context, createUniqueName('박자바'));
    const openPost = async (postId: string) => {
      const response = await page.goto(`/posts/${postId}`);
      await waitForAppReady(page);
      const content = page.getByTestId('app-shell-content');
      await expect(content.getByRole('heading', { level: 1 })).toHaveText('글을 찾을 수 없어요');

      return {
        httpStatus: response?.status(),
        title: await page.title(),
        content: await content.innerHTML(),
      };
    };

    const missingPost = await openPost(crypto.randomUUID());
    const privatePost = await openPost(privatePostId);

    expect(missingPost.httpStatus).toBe(404);
    expect(privatePost).toEqual(missingPost);
  });
});
