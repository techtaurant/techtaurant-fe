import { expect, type Page } from '@playwright/test';

const AUTH_CHECKING_MESSAGE = '로그인 상태를 확인하는 중입니다.';

// 로그인 버튼이거나, 내 메뉴다. 내 메뉴의 이름은 사이드바에서는 "김디비 내 프로필", 앱바에서는 "내 프로필 메뉴"다.
const LOGIN_BUTTON_OR_MY_MENU_NAME = /^로그인$|내 프로필$|^내 프로필 메뉴$/;

// 앱이 움직이기 시작하고 로그인 확인까지 끝나, 로그인 버튼이나 내 메뉴가 보일 때까지 기다린다.
export async function waitForAppReady(page: Page): Promise<void> {
  // 앱바와 사이드바가 화면 폭에 따라 번갈아 숨으므로, 문구와 버튼 모두 화면에 보이는 것만 본다.
  const loginButtonOrMyMenu = page.getByRole('button', { name: LOGIN_BUTTON_OR_MY_MENU_NAME });

  await expect(loginButtonOrMyMenu.filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText(AUTH_CHECKING_MESSAGE).filter({ visible: true })).toHaveCount(0);
}
