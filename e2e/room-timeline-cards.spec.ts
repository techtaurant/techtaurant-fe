import { expect, type Page, test } from '@playwright/test';

import { loginAsMember } from './common/member';
import { createMessage } from './common/message';
import { createRoom } from './common/room';
import { createUniqueName } from './common/unique-name';
const viewports = [
  { name: '데스크톱 1440px', width: 1440, height: 900 },
  { name: '모바일 390px', width: 390, height: 844 },
];

function getThread(page: Page, text: string) {
  return page.getByRole('region', { name: /대화$/ }).getByRole('article').filter({ hasText: text });
}

for (const viewport of viewports) {
  test.describe(`방 타임라인 메시지 카드 (${viewport.name})`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    test('카드에는 테두리가 없고 행 아래 구분선 하나만 있으며, hover하면 행 배경이 밝아진다', async ({ page }) => {
      const context = page.context();
      await loginAsMember(context, createUniqueName('독자'));
      const id = await createRoom(context, createUniqueName('통계'));
      await createMessage(context, { roomIds: [id], content: 'pg_stat_io로 백엔드별 통계를 봤어요.' });
      await page.goto(`/rooms/${id}`);

      const thread = getThread(page, 'pg_stat_io로 백엔드별');
      await expect(thread).toHaveCSS('border-top-width', '0px');
      await expect(thread).toHaveCSS('border-left-width', '0px');
      await expect(thread).toHaveCSS('border-bottom-width', '1px');

      const restingBackground = await thread.evaluate((element) => getComputedStyle(element).backgroundColor);
      await thread.getByText('pg_stat_io로 백엔드별', { exact: false }).hover();
      await expect
        .poll(() => thread.evaluate((element) => getComputedStyle(element).backgroundColor))
        .not.toBe(restingBackground);
    });
  });
}
