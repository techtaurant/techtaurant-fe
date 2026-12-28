import { expect, test } from '@playwright/test';

import { waitForAppReady } from './common/app-ready';
import { loginAsMember } from './common/member';
import { publishPost } from './common/post';
import { createUniqueName } from './common/unique-name';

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
});
