import { expect, test } from '@playwright/test';

import { followOrganization } from './common/follow';
import { loginAsMember } from './common/member';
import { createOrganization } from './common/organization';
import { createUniqueName } from './common/unique-name';

// 다크 기본 테마의 본문 글자 #FFFFFF
const FOREGROUND = 'rgb(255, 255, 255)';

const viewports = [
  { name: '데스크톱 1440px', width: 1440, height: 900 },
  { name: '모바일 390px', width: 390, height: 844 },
];

for (const viewport of viewports) {
  test.describe(`조직 화면 머리와 글 탭 (${viewport.name})`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    test('머리에 24px 굵은 조직 이름, 조직 블로그와 가입 방식, 조직 마크, 팔로워 수, 팔로잉 버튼이 보인다', async ({
      context,
      page,
    }) => {
      const name = createUniqueName('길드');
      await loginAsMember(context, createUniqueName('김디비'));
      const organizationId = await createOrganization(context, { name, isAcceptingJoinRequests: true });
      await followOrganization(context, organizationId);

      await page.goto(`/orgs/${organizationId}`);

      const organizationName = page.getByRole('heading', { level: 1, name });
      await expect(organizationName).toHaveCSS('font-size', '24px');
      await expect(organizationName).toHaveCSS('font-weight', '700');
      await expect(organizationName).toHaveCSS('color', FOREGROUND);
      await expect(page.getByText('조직 블로그 · 가입 요청 받는 중')).toBeVisible();
      await expect(page.getByText('팔로워 1명')).toBeVisible();
      await expect(page.getByTestId('app-shell-content').locator('[data-slot="avatar"]').first()).toHaveText('길');

      const followButton = page.getByRole('button', { name: '팔로잉' });
      await expect(followButton).toHaveAttribute('aria-pressed', 'true');
      const followButtonBox = await followButton.boundingBox();
      expect(followButtonBox?.height).toBeGreaterThanOrEqual(viewport.width < 768 ? 48 : 40);
    });

    test('로그인하지 않아도 조직 이름과 가입 방식이 보인다', async ({ browser, page }) => {
      const name = createUniqueName('길드');
      // 읽는 브라우저에 로그인 쿠키가 남지 않게, 조직은 다른 브라우저에서 만든다.
      const adminContext = await browser.newContext();
      await loginAsMember(adminContext, createUniqueName('김디비'));
      const organizationId = await createOrganization(adminContext, { name, isAcceptingJoinRequests: true });
      await adminContext.close();

      await page.goto(`/orgs/${organizationId}`);

      const organizationName = page.getByRole('heading', { level: 1, name });
      await expect(organizationName).toBeVisible();
      await expect(organizationName).toHaveCSS('font-size', '24px');
      await expect(organizationName).toHaveCSS('font-weight', '700');
      await expect(page.getByText('조직 블로그 · 가입 요청 받는 중')).toBeVisible();
      await expect(page.getByTestId('organization-viewer-role')).toHaveCount(0);
    });

    test('없는 조직 주소는 조직을 찾을 수 없다는 화면을 보인다', { tag: '@no-api' }, async ({ page }) => {
      const response = await page.goto('/orgs/nope');

      expect(response?.status()).toBe(404);
      await expect(page.getByRole('heading', { level: 1, name: '조직을 찾을 수 없어요' })).toBeVisible();
      await expect(page.getByRole('link', { name: '홈으로 가기' })).toHaveAttribute('href', '/');
    });
  });
}
