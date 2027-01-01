import { type BrowserContext, expect, type Page, test } from '@playwright/test';

import { getMyUserId, loginAsMember } from './common/member';
import { publishPost } from './common/post';
import { createUniqueName } from './common/unique-name';

const viewports = [
  { name: '데스크톱 1440px', width: 1440, height: 900 },
  { name: '모바일 390px', width: 390, height: 844 },
];

function profileTabList(page: Page) {
  return page.getByRole('tablist', { name: '프로필 글 종류' });
}

function profileTab(page: Page, tabName: string) {
  return profileTabList(page).getByRole('tab', { name: tabName, exact: true });
}

function tabPanel(page: Page) {
  return page.getByRole('tabpanel');
}

async function publishMyPost(context: BrowserContext) {
  await loginAsMember(context, createUniqueName('김디비'));
  const title = createUniqueName('프로필에 보이는 글');
  await publishPost(context, { title, content: '본문', tags: [createUniqueName('태그')] });
  return { profilePath: `/users/${await getMyUserId(context)}`, title };
}

for (const viewport of viewports) {
  test.describe(`프로필 탭 ${viewport.name}`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    test('?tab=posts 주소로 바로 열면 블로그 탭이 선택되고, 새로고침해도 같은 탭이다', async ({ context, page }) => {
      const { profilePath } = await publishMyPost(context);
      await page.goto(`${profilePath}?tab=posts`);

      await expect(profileTab(page, '블로그')).toHaveAttribute('aria-selected', 'true');
      await page.reload();
      await expect(profileTab(page, '블로그')).toHaveAttribute('aria-selected', 'true');
      await expect(profileTabList(page).getByRole('tab', { selected: true })).toHaveCount(1);
    });

    test('?tab= 없이 열거나 모르는 값이면 맨 앞의 블로그 탭이 열린다', async ({ context, page }) => {
      const { profilePath, title } = await publishMyPost(context);
      for (const path of [profilePath, `${profilePath}?tab=unknown`]) {
        await page.goto(path);

        await expect(profileTabList(page).getByRole('tab').first()).toHaveText('블로그');
        await expect(profileTab(page, '블로그')).toHaveAttribute('aria-selected', 'true');
        await expect(tabPanel(page).getByRole('link', { name: `블로그 글 ${title}` })).toBeVisible();
      }
    });
  });
}

test('블로그 탭의 첫 쪽은 서버가 HTML에 담아 보낸다', async ({ context }) => {
  const { profilePath, title } = await publishMyPost(context);

  const profileResponse = await context.request.get(profilePath);

  expect(await profileResponse.text()).toContain(`aria-label="블로그 글 ${title}"`);
});
