import { expect, test } from '@playwright/test';

import { loginAsMember } from './common/member';
import { publishPost } from './common/post';
import { createUniqueName } from './common/unique-name';

const FOREGROUND_DARK = 'rgb(255, 255, 255)';
const MUTED_TEXT_DARK = 'rgb(179, 179, 179)';

const viewports = [
  { name: '데스크톱 1440px', width: 1440, height: 900 },
  { name: '모바일 390px', width: 390, height: 844 },
];

for (const { name, width, height } of viewports) {
  test.describe(`검색 화면 (${name})`, () => {
    test.use({ viewport: { width, height } });

    test('본문에만 맞은 글은 첫 일치 주변 스니펫으로 보이고, 맞는 글자만 흰색 굵게 강조한다', async ({
      context,
      page,
    }) => {
      const keyword = createUniqueName('낱말');
      const title = createUniqueName('본문에서 찾는 글');
      // 첫 일치의 앞 40자부터 뒤 90자까지 잘리므로 앞뒤를 그보다 길게 쓴다.
      const longText = '리눅스 커널이 바뀐 뒤로 디스크를 읽는 방법이 달라졌어요. '.repeat(5);
      await loginAsMember(context, createUniqueName('김디비'));
      await publishPost(context, {
        title,
        content: `${longText}${keyword} 설정을 켰어요. ${longText}`,
        tags: [createUniqueName('e2e')],
      });

      await page.goto(`/search?query=${encodeURIComponent(keyword)}&tab=posts`);

      const snippet = page
        .getByTestId('search-results-posts')
        .getByRole('link', { name: title })
        .getByTestId('search-result-snippet');
      await expect(snippet).toHaveText(new RegExp(`^… .*${keyword} 설정을 켰어요\\..* …$`));
      await expect(snippet).toHaveCSS('color', MUTED_TEXT_DARK);

      const highlightedText = snippet.locator('mark');
      await expect(highlightedText).toHaveText([keyword]);
      await expect(highlightedText).toHaveCSS('color', FOREGROUND_DARK);
      await expect(highlightedText).toHaveCSS('font-weight', '700');
      await expect(highlightedText).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    });
  });
}
