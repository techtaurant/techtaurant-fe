import { type BrowserContext, expect, type Page, test } from '@playwright/test';

import { loginAsMember } from './common/member';
import { publishPost } from './common/post';
import { createUniqueName } from './common/unique-name';

test.use({ viewport: { width: 1440, height: 900 } });

async function publishOriginal(context: BrowserContext) {
  await loginAsMember(context, createUniqueName('글쓴이'));
  const title = createUniqueName('원문');
  const content = '고치기 전 본문';
  const id = await publishPost(context, { title, content, tags: ['e2e'] });
  return { title, content, editPath: `/write?postId=${id}`, id };
}

async function expectBlocked(page: Page, editPath: string) {
  await expect(page).toHaveURL(editPath);
  await expect(page.getByPlaceholder('제목을 입력해주세요')).toHaveCount(0);
  await expect(page.getByPlaceholder('내용을 입력해주세요')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^(수정하기|수정 저장|임시 ?저장|발행하기)$/ })).toHaveCount(0);
}

test('내 발행 글을 고쳐 저장하면 글 화면으로 이동하고 다시 열면 고친 내용이 보인다', async ({ page }) => {
  // Given
  const post = await publishOriginal(page.context());
  const title = page.getByPlaceholder('제목을 입력해주세요');
  const content = page.getByPlaceholder('내용을 입력해주세요');
  const editedTitle = createUniqueName('수정한 글');
  await page.goto(post.editPath);
  await expect(title).toHaveValue(post.title);
  await expect(content).toHaveValue(post.content);

  // When
  await title.fill(editedTitle);
  await page.getByRole('textbox', { name: /카테고리/ }).fill('개발');
  await content.fill('고친 본문');
  await page.getByRole('button', { name: '수정하기', exact: true }).click();

  // Then
  await expect(page).toHaveURL(`/posts/${post.id}`);
  await page.goto(post.editPath);
  await expect(title).toHaveValue(editedTitle);
  await expect(content).toHaveValue('고친 본문');
});

test('원문을 기다리거나 조회에 실패하면 저장할 수 없고 다시 시도하면 원문이 열린다', async ({ page }) => {
  // Given
  const post = await publishOriginal(page.context());
  const patches: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'PATCH') patches.push(request.url());
  });
  const started = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  await page.route(
    `**/api/posts/drafts/${post.id}`,
    async (route) => {
      started.resolve();
      await release.promise;
      await route.fulfill({ status: 500, body: '' });
    },
    { times: 1 },
  );

  // When
  await page.goto(post.editPath, { waitUntil: 'domcontentloaded' });
  await started.promise;
  try {
    await expectBlocked(page, post.editPath);
  } finally {
    release.resolve();
  }

  // Then
  await expect(page.getByText('글을 불러오지 못했어요.', { exact: true })).toBeVisible();
  await expectBlocked(page, post.editPath);
  await page.getByRole('button', { name: '다시 시도' }).click();
  await expect(page.getByPlaceholder('제목을 입력해주세요')).toHaveValue(post.title);
  await expect(page.getByPlaceholder('내용을 입력해주세요')).toHaveValue(post.content);
  await expect(page.getByRole('button', { name: '수정하기', exact: true })).toBeEnabled();
  expect(patches).toEqual([]);
});

test('남의 글 수정 주소를 열면 새 글로 바뀌지 않고 안내와 글로 돌아갈 링크가 보인다', async ({ browser, page }) => {
  // Given
  const author = await browser.newContext();
  const post = await publishOriginal(author).finally(() => author.close());
  await loginAsMember(page.context(), createUniqueName('독자'));

  // When
  await page.goto(post.editPath);

  // Then
  await expect(page.getByText('이 글을 고칠 수 없어요', { exact: true })).toBeVisible();
  await expectBlocked(page, post.editPath);
  await expect(page.getByRole('link', { name: '글로 돌아가기' })).toHaveAttribute('href', `/posts/${post.id}`);
});

test('수정 중 권한을 잃으면 나가기를 취소해도 내용이 가려지고 확인해야 글 화면으로 이동한다', async ({ page }) => {
  // Given
  const post = await publishOriginal(page.context());
  const now = Date.now();
  await page.clock.setFixedTime(now);
  await page.goto(post.editPath);
  const title = page.getByPlaceholder('제목을 입력해주세요');
  await expect(title).toHaveValue(post.title);
  const editedTitle = createUniqueName('저장 전');
  await title.fill(editedTitle);
  await page.route(`**/api/posts/drafts/${post.id}`, async (route) => {
    const response = await route.fetch();
    const json = await response.json();
    json.data.canEdit = false;
    await route.fulfill({ response, json });
  });

  // When
  // React Query의 1분 캐시가 만료된 뒤 창으로 돌아와 원문을 다시 읽는다.
  await page.clock.setFixedTime(now + 61_000);
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange', { bubbles: true })));
  const notice = page.getByText('이 글을 고칠 수 없어요', { exact: true });
  const leave = page.getByRole('link', { name: '글로 돌아가기' });
  const dialog = page.getByRole('alertdialog', { name: '저장하지 않은 내용을 버리고 나갈까요?' });
  await expect(notice).toBeVisible();
  await leave.click();
  await expect(dialog).toBeVisible();
  await expect(page).toHaveURL(post.editPath);
  await dialog.getByRole('button', { name: '계속 머무르기' }).click();

  // Then
  await expect(dialog).toHaveCount(0);
  await expect(notice).toBeVisible();
  await expectBlocked(page, post.editPath);
  for (const text of [post.title, editedTitle, post.content]) {
    await expect(page.getByText(text, { exact: true })).toHaveCount(0);
  }
  await leave.click();
  await dialog.getByRole('button', { name: '나가기', exact: true }).click();
  await expect(page).toHaveURL(`/posts/${post.id}`);
});
