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

function profileMenuDrawer(page: Page) {
  return page.getByRole('dialog', { name: '내 프로필 메뉴' });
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

// 메뉴는 살짝 커지며 나타난다. 그동안 재면 실제보다 작으므로 움직임이 끝나기를 기다린다.
async function waitForAnimationsToFinish(container: Locator) {
  await container.evaluate((element) =>
    Promise.all(element.getAnimations({ subtree: true }).map((animation) => animation.finished)),
  );
}

async function heightsOf(locators: Locator[]) {
  return Promise.all(locators.map(async (locator) => (await locator.boundingBox())?.height ?? 0));
}

test.describe('내 프로필 메뉴 데스크톱 1440px', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('사이드바 맨 아래 내 프로필 버튼이 머리, 네 묶음이 있는 메뉴를 연다', async ({ context, page }) => {
    const myName = await loginAsNewMember(context);
    await page.goto('/');

    await sidebarProfileButton(page, myName).click();

    const menu = profileMenu(page);
    await expect(menu).toBeVisible();
    await expect(menu.getByText(myName, { exact: true })).toBeVisible();
    for (const groupName of ['내 콘텐츠', '도구', '화면 모드', '계정']) {
      await expect(menu.getByRole('group', { name: groupName })).toBeVisible();
    }
    await expect(menu.getByRole('menuitem', { name: '임시 저장 글' })).toHaveAttribute('href', '/write/drafts');
    expect(await countGreenFilledElements(menu)).toBe(0);
    await waitForAnimationsToFinish(menu);
    const itemHeights = await heightsOf(await menu.locator('[role="menuitem"], [role="menuitemradio"]').all());
    expect(Math.min(...itemHeights)).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
  });

  test('메뉴 항목을 누르면 그 화면으로 가고 메뉴가 닫힌다', async ({ context, page }) => {
    const myName = await loginAsNewMember(context);
    await page.goto('/');
    await sidebarProfileButton(page, myName).click();

    await profileMenu(page).getByRole('menuitem', { name: '에이전트와 토큰' }).click();

    await expect(page).toHaveURL('/agents');
    await expect(profileMenu(page)).toBeHidden();
  });

  test('내 프로필을 누르면 내 프로필 화면으로 가고 메뉴가 닫힌다', async ({ context, page }) => {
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

test.describe('내 프로필 메뉴 모바일 390px', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('하단 탭 프로필로 내 프로필에 가고, 앱바 메뉴 버튼이 아래에서 올라오는 시트를 연다', async ({
    context,
    page,
  }) => {
    const myName = await loginAsNewMember(context);
    const myUserId = await getMyUserId(context);
    await page.goto('/');
    await page.getByRole('navigation', { name: '하단 메뉴' }).getByRole('link', { name: '프로필' }).click();
    await expect(page).toHaveURL(`/users/${myUserId}`);

    const menuButton = page.getByTestId('mobile-app-bar').getByRole('button', { name: '내 프로필 메뉴' });
    expect((await menuButton.boundingBox())?.height).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
    await menuButton.click();

    const drawer = profileMenuDrawer(page);
    await expect(drawer).toBeVisible();
    await expect(drawer.getByText(myName, { exact: true })).toBeVisible();
    // 아래에서 올라오는 움직임이 끝나면 시트 아래 끝이 화면 아래 끝에 붙는다.
    await expect
      .poll(async () => {
        const drawerBox = await drawer.boundingBox();
        return Math.round((drawerBox?.y ?? 0) + (drawerBox?.height ?? 0));
      })
      .toBe(844);
    expect(await countGreenFilledElements(drawer)).toBe(0);
    const rowHeights = await heightsOf([
      ...(await drawer.getByRole('link').all()),
      ...(await drawer.getByRole('button').all()),
    ]);
    expect(Math.min(...rowHeights)).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);

    await page.keyboard.press('Escape');

    await expect(drawer).toBeHidden();
    await expect(menuButton).toBeFocused();
  });

  test('시트의 도구에서 에이전트와 토큰을 열면 시트가 닫히고 앱바에 화면 제목이 보인다', async ({ context, page }) => {
    await loginAsNewMember(context);
    await page.goto('/');
    const appBar = page.getByTestId('mobile-app-bar');
    await appBar.getByRole('button', { name: '내 프로필 메뉴' }).click();
    const drawer = profileMenuDrawer(page);

    await drawer.getByRole('group', { name: '도구' }).getByRole('link', { name: '에이전트와 토큰' }).click();

    await expect(page).toHaveURL('/agents');
    await expect(drawer).toBeHidden();
    await expect(appBar).toHaveText('에이전트와 토큰');
  });

  test('시트에서 라이트를 고르면 새로고침해도 유지된다', async ({ context, page }) => {
    await loginAsNewMember(context);
    await page.goto('/');
    await page.getByRole('button', { name: '내 프로필 메뉴' }).click();

    await profileMenuDrawer(page).getByRole('button', { name: '라이트' }).click();

    await expect(page.locator('html')).toHaveClass(/\blight\b/);
    expect(await page.evaluate((key) => localStorage.getItem(key), THEME_STORAGE_KEY)).toBe('light');
    await page.reload();
    await expect(page.locator('html')).toHaveClass(/\blight\b/);
    await page.getByRole('button', { name: '내 프로필 메뉴' }).click();
    await expect(profileMenuDrawer(page).getByRole('button', { name: '라이트' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });
});

test.describe('내 프로필 메뉴 모바일 가로 640x360', () => {
  test.use({ viewport: { width: 640, height: 360 } });

  test('시트가 화면보다 길면 안에서 스크롤해 맨 아래 "로그아웃"을 누른다', async ({ context, page }) => {
    await loginAsNewMember(context);
    await page.goto('/');
    await page.getByRole('button', { name: '내 프로필 메뉴' }).click();
    const drawer = profileMenuDrawer(page);
    const logoutButton = drawer.getByRole('button', { name: '로그아웃' });
    await expect(drawer.getByRole('link', { name: '내 프로필' })).toBeInViewport({ ratio: 1 });
    await expect(logoutButton).not.toBeInViewport();

    await drawer.hover();
    await page.mouse.wheel(0, 2000);

    await expect(logoutButton).toBeInViewport({ ratio: 1 });
    await logoutButton.click();
    await expect(page.getByTestId('mobile-app-bar').getByRole('button', { name: '로그인' })).toBeVisible();
  });
});
