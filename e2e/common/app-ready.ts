import { expect, type Page } from '@playwright/test';

const AUTH_CHECKING_MESSAGE = '로그인 상태를 확인하는 중입니다.';

// 앱이 움직이기 시작하고 로그인 확인까지 끝나, 로그인 버튼이나 내 메뉴가 보일 때까지 기다린다.
export async function waitForAppReady(page: Page): Promise<void> {
  // 좁은 화면에서는 로그인 버튼의 글자가 숨어 이름이 없다. 그래서 이름 대신 헤더의 마지막 버튼이라는 자리로 찾는다.
  const loginButtonOrMyMenu = page.getByRole('banner').getByRole('button').last();

  await expect(loginButtonOrMyMenu).toBeVisible();
  await expect(page.getByText(AUTH_CHECKING_MESSAGE)).toHaveCount(0);
}
