import { type BrowserContext, expect, type Locator, type Page, test } from '@playwright/test';

import { getMyUserId, loginAsMember } from './common/member';
import { createUniqueName } from './common/unique-name';

const THEME_STORAGE_KEY = 'theme';
const BRAND_GREEN = 'rgb(30, 215, 96)';
const MIN_TOUCH_TARGET = 44;

function sidebarProfileButton(page: Page, myName: string) {
  return page
    .locator('[data-slot="sidebar-container"]')
    .getByRole('button', { name: new RegExp(`${myName}\\s*내 프로필`) });
}

function profileMenu(page: Page) {
  return page.getByRole('menu');
}

async function loginAsNewMember(context: BrowserContext) {
  const myName = createUniqueName('김디비');
  await loginAsMember(context, myName);
  return myName;
}

async function countGreenFilledElements(container: Locator) {
  return container.evaluate(
    (element, green) =>
      [element, ...element.querySelectorAll('*')].filter((node) => getComputedStyle(node).backgroundColor === green)
        .length,
    BRAND_GREEN,
  );
}

async function heightsOf(locators: Locator[]) {
  return Promise.all(locators.map(async (locator) => (await locator.boundingBox())?.height ?? 0));
}

test.describe('내 프로필 메뉴 데스크톱 1440px', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('사이드바 맨 아래 내 프로필 버튼이 머리, 세 묶음이 있는 메뉴를 연다', async ({ context, page }) => {
    const myName = await loginAsNewMember(context);
    await page.goto('/');

    await sidebarProfileButton(page, myName).click();

    const menu = profileMenu(page);
    await expect(menu).toBeVisible();
    await expect(menu.getByText(myName, { exact: true })).toBeVisible();
    for (const groupName of ['내 콘텐츠', '화면 모드', '계정']) {
      await expect(menu.getByRole('group', { name: groupName })).toBeVisible();
    }
    await expect(menu.getByRole('menuitem', { name: '임시 저장 글' })).toHaveAttribute('href', '/write/drafts');
    expect(await countGreenFilledElements(menu)).toBe(0);
    const itemHeights = await heightsOf(await menu.locator('[role="menuitem"], [role="menuitemradio"]').all());
    expect(Math.min(...itemHeights)).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
  });

  test('메뉴 항목을 누르면 그 화면으로 가고 메뉴가 닫힌다', async ({ context, page }) => {
    const myName = await loginAsNewMember(context);
    const myUserId = await getMyUserId(context);
    await page.goto('/');
    await sidebarProfileButton(page, myName).click();

    await profileMenu(page).getByRole('menuitem', { name: '내 프로필' }).click();

    await expect(page).toHaveURL(`/users/${myUserId}`);
    await expect(profileMenu(page)).toBeHidden();
  });

  test('라이트로 바꾸면 바로 적용되고 새로고침해도 유지된다', async ({ context, page }) => {
    const myName = await loginAsNewMember(context);
    await page.goto('/');
    await sidebarProfileButton(page, myName).click();

    await profileMenu(page).getByRole('menuitemradio', { name: '라이트' }).click();

    await expect(page.locator('html')).toHaveClass(/\blight\b/);
    expect(await page.evaluate((key) => localStorage.getItem(key), THEME_STORAGE_KEY)).toBe('light');

    await page.reload();

    await expect(page.locator('html')).toHaveClass(/\blight\b/);
    await sidebarProfileButton(page, myName).click();
    await expect(profileMenu(page).getByRole('menuitemradio', { name: '라이트' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
  });

  test('키보드로 메뉴를 열면 첫 항목에 포커스가 가고, 화살표로 옮겨 다니며, Esc로 닫으면 버튼으로 포커스가 돌아온다', async ({
    context,
    page,
  }) => {
    const myName = await loginAsNewMember(context);
    await page.goto('/');
    await sidebarProfileButton(page, myName).focus();

    await page.keyboard.press('Enter');

    const menu = profileMenu(page);
    await expect(menu).toBeVisible();
    await expect(menu.getByRole('menuitem', { name: '내 프로필' })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(menu.getByRole('menuitem', { name: '임시 저장 글' })).toBeFocused();

    await page.keyboard.press('Escape');

    await expect(menu).toBeHidden();
    await expect(sidebarProfileButton(page, myName)).toBeFocused();
  });
});

test.describe('내 프로필 메뉴 태블릿 1024px', () => {
  test.use({ viewport: { width: 1024, height: 768 } });

  test('아이콘 레일의 내 프로필 버튼이 버튼 오른쪽에 메뉴를 연다', async ({ context, page }) => {
    const myName = await loginAsNewMember(context);
    await page.goto('/');
    const sidebarRail = page.locator('[data-slot="sidebar-container"]');
    await expect.poll(async () => (await sidebarRail.boundingBox())?.width).toBe(72);

    await sidebarProfileButton(page, myName).click();

    await expect(profileMenu(page)).toBeVisible();
    const buttonBox = await sidebarProfileButton(page, myName).boundingBox();
    const buttonRight = (buttonBox?.x ?? 0) + (buttonBox?.width ?? 0);
    // 열림 애니메이션(살짝 커지며 나타남)이 끝난 자리를 본다.
    await expect.poll(async () => (await profileMenu(page).boundingBox())?.x ?? 0).toBeGreaterThanOrEqual(buttonRight);
  });
});
