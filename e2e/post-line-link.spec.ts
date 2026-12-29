import { type BrowserContext, expect, test } from '@playwright/test';

import { loginAsMember } from './common/member';
import { getPostLines, publishPost } from './common/post';
import { createUniqueName } from './common/unique-name';

async function publishPostWithLines(context: BrowserContext, sourceLines: string[]) {
  await loginAsMember(context, createUniqueName('김디비'));
  const postId = await publishPost(context, {
    title: createUniqueName('줄 링크로 여는 글'),
    content: sourceLines.join('\n'),
    tags: [createUniqueName('e2e')],
  });
  const postLines = await getPostLines(context, postId);
  const getLineId = (sourceLine: string) => {
    const lineNumber = sourceLines.indexOf(sourceLine) + 1;
    return postLines.find((line) => line.lineNumber === lineNumber)!.id;
  };

  return { postId, getLineId };
}

test.describe('줄 링크로 여는 글', () => {
  test('문단, 목록 항목, 코드의 줄 id가 본문에 있고 그 줄에 원문의 글자가 있다', async ({ context, page }) => {
    const { postId, getLineId } = await publishPostWithLines(context, [
      '비동기 I/O를 켜면 읽기가 빨라져요.',
      '',
      '- 첫째 항목이에요.',
      '- 둘째 항목이에요.',
      '',
      '~~~sql',
      'SHOW io_method;',
      'SELECT pg_reload_conf();',
      '~~~',
    ]);

    for (const { sourceLine, text } of [
      { sourceLine: '비동기 I/O를 켜면 읽기가 빨라져요.', text: '비동기 I/O를 켜면 읽기가 빨라져요.' },
      { sourceLine: '- 둘째 항목이에요.', text: '둘째 항목이에요.' },
      { sourceLine: 'SELECT pg_reload_conf();', text: 'SELECT pg_reload_conf();' },
    ]) {
      const lineId = getLineId(sourceLine);
      await page.goto(`/posts/${postId}?line=${lineId}`);

      await expect(page.locator(`[data-line="${lineId}"]`)).toHaveText(text);
    }
  });

  test('?line= 주소로 바로 열면 그 줄이 화면 안에 있고 주소의 line이 남는다', async ({ context, page }) => {
    await page.setViewportSize({ width: 1180, height: 820 });
    const paragraphs = Array.from({ length: 60 }, (_, index) => `${index + 1}번째 문단이에요.`);
    const { postId, getLineId } = await publishPostWithLines(
      context,
      paragraphs.flatMap((paragraph) => [paragraph, '']),
    );
    const lineId = getLineId('40번째 문단이에요.');

    await page.goto(`/posts/${postId}?line=${lineId}`);

    await expect(page.locator(`[data-line="${lineId}"]`)).toHaveText('40번째 문단이에요.');
    await expect(page.locator(`[data-line="${lineId}"]`)).toBeInViewport();
    await expect(page).toHaveURL(new RegExp(`\\?line=${lineId}$`));
  });
});
