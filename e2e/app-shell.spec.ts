import { expect, type Locator, type Page, test } from '@playwright/test';

import { requestApi } from './common/api';
import { waitForAppReady } from './common/app-ready';
import { followOrganization, followUser } from './common/follow';
import { getMyUserId, loginAsMember } from './common/member';
import { createMessage } from './common/message';
import { createOrganization } from './common/organization';
import { publishPost } from './common/post';
import { createRoom } from './common/room';
import { createUniqueName } from './common/unique-name';

// 다크 테마의 패널 색: 사이드바 #121212, 본문 패널 #181818
const DARK_SIDEBAR = 'rgb(18, 18, 18)';
const DARK_CARD = 'rgb(24, 24, 24)';
const TRANSPARENT = 'rgba(0, 0, 0, 0)';

function sidebarPanel(page: Page) {
  return page.locator('[data-slot="sidebar-inner"]');
}

function sidebarRail(page: Page) {
  return page.locator('[data-slot="sidebar-container"]');
}

function mainPanel(page: Page) {
  return page.locator('[data-slot="sidebar-inset"]');
}

function tabBar(page: Page) {
  return page.getByRole('navigation', { name: '하단 메뉴' });
}

async function widthOf(locator: Locator) {
  return (await locator.boundingBox())?.width;
}

// 포커스 링은 box-shadow(ring)나 outline으로 그린다. 둘 중 하나라도 보이면 링이 있다고 본다.
// 색이 투명하거나 크기가 0이면 그려져도 보이지 않으므로 링으로 치지 않는다.
async function hasVisibleFocusRing(locator: Locator) {
  return locator.evaluate((element) => {
    const { boxShadow, outlineColor, outlineStyle, outlineWidth } = getComputedStyle(element);
    const isTransparent = (color: string) => /^rgba\(.*, 0\)$|\/ 0\)$/.test(color);

    // "rgb(255, 255, 255) 0px 0px 0px 2px"처럼 색 뒤에 길이가 오는 그림자가 쉼표로 이어진다.
    const shadows = boxShadow.matchAll(/([a-z]+\([^)]*\))([^,]*)/g);
    const hasVisibleShadow = [...shadows].some(([, color, lengths]) => !isTransparent(color) && /[1-9]/.test(lengths));
    const hasVisibleOutline = outlineStyle !== 'none' && outlineWidth !== '0px' && !isTransparent(outlineColor);

    return hasVisibleShadow || hasVisibleOutline;
  });
}

// Tab을 눌러 가며 targets가 순서대로 포커스를 받는지, 받을 때 포커스 링이 보이는지 확인한다.
async function expectTabReachesWithFocusRing(page: Page, targets: Locator[], maxTabPresses: number) {
  const reachedTargets = new Set<number>();
  for (let pressCount = 0; pressCount < maxTabPresses && reachedTargets.size < targets.length; pressCount += 1) {
    await page.keyboard.press('Tab');
    for (const [targetIndex, target] of targets.entries()) {
      if (
        !reachedTargets.has(targetIndex) &&
        (await target.evaluate((element) => element === document.activeElement))
      ) {
        expect(targetIndex).toBe(reachedTargets.size);
        // 링의 색이 서서히 바뀌는 버튼도 있어 다 나타날 때까지 기다린다.
        await expect
          .poll(() => hasVisibleFocusRing(target), { message: `${await target.textContent()} 포커스 링` })
          .toBe(true);
        reachedTargets.add(targetIndex);
      }
    }
  }
  expect(reachedTargets.size).toBe(targets.length);
}

test.describe('앱 셸 데스크톱 1440px', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test(
    '펼친 사이드바 280px와 본문이 12px 둥근 별도 패널로 8px 떨어져 있고 하단 탭은 없다',
    { tag: '@no-api' },
    async ({ page }) => {
      await page.goto('/search');

      await expect(sidebarPanel(page)).toBeVisible();
      await expect(tabBar(page)).toBeHidden();

      expect(await widthOf(sidebarPanel(page))).toBe(280);
      await expect(sidebarPanel(page)).toHaveCSS('border-radius', '12px');
      await expect(mainPanel(page)).toHaveCSS('border-radius', '12px');
      await expect(sidebarPanel(page)).toHaveCSS('background-color', DARK_SIDEBAR);
      await expect(mainPanel(page)).toHaveCSS('background-color', DARK_CARD);

      const sidebarBox = await sidebarPanel(page).boundingBox();
      const mainBox = await mainPanel(page).boundingBox();
      expect((mainBox?.x ?? 0) - ((sidebarBox?.x ?? 0) + (sidebarBox?.width ?? 0))).toBe(8);
    },
  );

  test('메뉴와 참여한 방 행으로 화면을 옮기고 현재 항목에 aria-current를 단다', async ({ context, page }) => {
    await loginAsMember(context, createUniqueName('김디비'));
    const name = createUniqueName('PostgreSQL');
    const roomId = await createRoom(context, name);
    await page.goto('/');
    const mainNavigation = page.getByRole('navigation', { name: '주 메뉴' });

    await mainNavigation.getByRole('link', { name: '검색' }).click();

    await expect(page).toHaveURL('/search');
    await expect(page.getByRole('heading', { level: 1, name: '검색' })).toBeVisible();
    await expect(mainNavigation.getByRole('link', { name: '검색' })).toHaveAttribute('aria-current', 'page');
    await expect(mainNavigation.getByRole('link', { name: '홈' })).not.toHaveAttribute('aria-current', 'page');

    const room = sidebarPanel(page).getByRole('link', { name });
    await room.click();

    await expect(page).toHaveURL(`/rooms/${roomId}`);
    await expect(page.getByRole('heading', { level: 1, name: `#${name}` })).toBeVisible();
    await expect(room).toHaveAttribute('aria-current', 'page');
    await expect(mainNavigation.getByRole('link', { name: /^방/ })).toHaveAttribute('aria-current', 'page');
  });

  test('방과 활동에 안 읽음 점 배지가 보인다', async ({ browser, context, page }) => {
    await loginAsMember(context, createUniqueName('김디비'));
    const myUserId = await getMyUserId(context);
    const followerContext = await browser.newContext();
    await loginAsMember(followerContext, createUniqueName('박자바'));
    await followUser(followerContext, myUserId);
    const name = createUniqueName('Kotlin');
    const roomId = await createRoom(context, name);
    await createMessage(followerContext, { roomIds: [roomId], content: createUniqueName('새 메시지') });
    await followerContext.close();

    await page.goto('/');

    const mainNavigation = page.getByRole('navigation', { name: '주 메뉴' });
    await expect(sidebarPanel(page).getByRole('link', { name: `${name} 1개 안 읽음` })).toBeVisible();
    await expect(mainNavigation.getByTestId('unread-dot-rooms')).toBeVisible();
    await expect(mainNavigation.getByRole('link', { name: /^방\s*읽지 않은 메시지 있음$/ })).toBeVisible();
    await expect(mainNavigation.getByTestId('unread-dot-activity')).toBeVisible();
    await expect(mainNavigation.getByRole('link', { name: /^활동\s*읽지 않은 알림 있음$/ })).toBeVisible();
  });

  test('Tab 키로 메뉴, 참여한 방, 팔로우한 조직, 내 프로필에 닿고 포커스 링이 보인다', async ({ context, page }) => {
    const myName = createUniqueName('김디비');
    await loginAsMember(context, myName);
    const roomName = createUniqueName('PostgreSQL');
    await createRoom(context, roomName);
    const organizationName = createUniqueName('운영 DB 길드');
    const organizationId = await createOrganization(context, { name: organizationName });
    await followOrganization(context, organizationId);
    const room = sidebarPanel(page).getByRole('link', { name: roomName });
    const organization = sidebarPanel(page).getByRole('link', { name: organizationName });
    await page.goto('/search');
    // 로그인 확인이 끝나야 "활동", "에이전트와 토큰", "글쓰기", 내 프로필이 나타난다.
    await waitForAppReady(page);
    const mainNavigation = page.getByRole('navigation', { name: '주 메뉴' });

    await expect(room).toBeVisible();
    await expect(organization).toBeVisible();
    await expectTabReachesWithFocusRing(
      page,
      [
        page.getByRole('link', { name: 'Buzzet 홈' }),
        page.getByRole('button', { name: '사이드바 접기' }),
        ...['홈', '검색', '방', /^활동/, '에이전트와 토큰', '글쓰기'].map((name) =>
          mainNavigation.getByRole('link', { name }),
        ),
        room,
        organization,
        page.getByRole('button', { name: new RegExp(`${myName}\\s*내 프로필`) }),
      ],
      40,
    );
  });
});

test.describe('앱 셸 태블릿 1024px', () => {
  test.use({ viewport: { width: 1024, height: 768 } });

  test(
    '72px 아이콘 레일로 접혀 목록을 숨기고, 툴팁으로 이름을 보이며, 펼칠 수 있다',
    { tag: '@no-api' },
    async ({ page }) => {
      await page.goto('/search');

      await expect(sidebarPanel(page)).toBeVisible();
      await expect(tabBar(page)).toBeHidden();
      await expect.poll(() => widthOf(sidebarRail(page))).toBe(72);

      await page.getByRole('navigation', { name: '주 메뉴' }).getByRole('link', { name: '검색' }).hover();
      await expect(page.locator('[data-slot="tooltip-content"]').filter({ hasText: '검색' })).toBeVisible();

      await page.getByRole('button', { name: '사이드바 펼치기' }).click();

      await expect.poll(() => widthOf(sidebarRail(page))).toBe(296);
    },
  );

  test('아이콘 레일에서는 참여한 방을 숨기고 사이드바를 펼치면 보여 준다', async ({ context, page }) => {
    await loginAsMember(context, createUniqueName('김디비'));
    const name = createUniqueName('React');
    await createRoom(context, name);
    const room = sidebarPanel(page).getByRole('link', { name });
    await page.goto('/search');
    await waitForAppReady(page);
    await expect.poll(() => widthOf(sidebarRail(page))).toBe(72);
    await expect(page.getByText('참여한 방')).toBeHidden();
    await expect(room).toBeHidden();

    await page.getByRole('button', { name: '사이드바 펼치기' }).click();

    await expect(page.getByText('참여한 방')).toBeVisible();
    await expect(room).toBeVisible();
  });

  test('레일 메뉴로 화면을 옮긴다', async ({ context, page }) => {
    await loginAsMember(context, createUniqueName('김디비'));
    await page.goto('/');
    await waitForAppReady(page);
    await expect.poll(() => widthOf(sidebarRail(page))).toBe(72);

    await page.getByRole('navigation', { name: '주 메뉴' }).getByRole('link', { name: '에이전트와 토큰' }).click();

    await expect(page).toHaveURL('/agents');
    await expect(page.getByRole('heading', { level: 1, name: '에이전트와 토큰' })).toBeVisible();
  });
});

test.describe('앱 셸 낮은 창 1024×300px', () => {
  test.use({ viewport: { width: 1024, height: 300 } });

  test('레일에서 가려진 "글쓰기"를 휠로 내려 누를 수 있고, 레일의 폭은 72px 그대로다', async ({ context, page }) => {
    await loginAsMember(context, createUniqueName('김디비'));
    await page.goto('/search');
    await waitForAppReady(page);
    const mainNavigation = page.getByRole('navigation', { name: '주 메뉴' });
    const writeLink = mainNavigation.getByRole('link', { name: '글쓰기' });
    await expect.poll(() => widthOf(sidebarRail(page))).toBe(72);
    await expect(writeLink).not.toBeInViewport();

    await mainNavigation.getByRole('link', { name: '검색' }).hover();
    await page.mouse.wheel(0, 300);

    // click()은 가려진 링크를 스스로 스크롤해 누르므로, 휠만으로 다 보이는지 먼저 확인한다.
    await expect(writeLink).toBeInViewport({ ratio: 1 });
    expect(await widthOf(sidebarRail(page))).toBe(72);

    await writeLink.click();

    await expect(page).toHaveURL('/write');
  });
});

test.describe('앱 셸 가로로 눕힌 휴대폰 844×390px', () => {
  test.use({ viewport: { width: 844, height: 390 } });

  test('양옆에 노치 자리가 47px씩 있어도 레일과 본문이 가리지 않는다', { tag: '@no-api' }, async ({ page }) => {
    const devTools = await page.context().newCDPSession(page);
    await devTools.send('Emulation.setSafeAreaInsetsOverride', { insets: { left: 47, right: 47 } });
    await page.goto('/search');

    // viewport-fit=cover가 없으면 아이폰은 노치 자리의 크기를 알려 주지 않는다.
    await expect(page.locator('meta[name="viewport"]')).toHaveAttribute(
      'content',
      /width=device-width.*viewport-fit=cover/,
    );
    // 레일은 화면이 열린 뒤에 접힌다. 다 접힌 뒤에 위치를 잰다.
    await expect.poll(() => widthOf(sidebarRail(page))).toBe(72);
    const railBox = await sidebarRail(page).boundingBox();
    const mainBox = await mainPanel(page).boundingBox();
    expect(railBox?.x).toBe(47);
    expect(mainBox?.x).toBe(47 + 72);
    // 본문 패널은 오른쪽에 8px 여백이 있다.
    expect((mainBox?.x ?? 0) + (mainBox?.width ?? 0)).toBe(844 - 47 - 8);
  });
});

test.describe('앱 셸 모바일 390px', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('하단 탭 6개와 화면 제목이 있는 56px 앱바가 보이고 사이드바는 없다', async ({ context, page }) => {
    await loginAsMember(context, createUniqueName('김디비'));
    await page.goto('/activity');
    await waitForAppReady(page);

    await expect(sidebarPanel(page)).toHaveCount(0);
    await expect(tabBar(page).getByRole('link')).toHaveText(['홈', '검색', '방', '글쓰기', /^활동/, '프로필']);
    const activityTab = tabBar(page).getByRole('link', { name: /^활동/ });
    await expect(activityTab).toHaveAttribute('aria-current', 'page');
    await expect(activityTab).toHaveCSS('font-weight', '700');

    // 브라우저는 main 안에 있는 header를 banner로 읽지 않는다.
    const appBar = page.getByRole('banner');
    await expect(appBar).toHaveText('활동');
    expect((await appBar.boundingBox())?.height).toBe(56);
  });

  test('하단 탭으로 화면을 옮긴다', async ({ context, page }) => {
    const myName = createUniqueName('김디비');
    await loginAsMember(context, myName);
    const myUserId = await getMyUserId(context);
    await page.goto('/');

    await tabBar(page).getByRole('link', { name: '프로필' }).click();

    await expect(page).toHaveURL(`/users/${myUserId}`);
    await expect(page.getByRole('heading', { level: 1, name: myName })).toBeVisible();
    await expect(tabBar(page).getByRole('link', { name: '프로필' })).toHaveAttribute('aria-current', 'page');
  });

  test('끝까지 스크롤해도 하단 탭이 본문 끝을 가리지 않고, 앱바는 표면색으로 채워진다', async ({ context, page }) => {
    await loginAsMember(context, createUniqueName('김디비'));
    const title = createUniqueName('긴 글');
    const content = Array.from({ length: 60 }, (_, index) => `${index + 1}번째 문단이에요.`).join('\n\n');
    const postId = await publishPost(context, { title, content, tags: [createUniqueName('e2e')] });
    await page.goto(`/posts/${postId}`);
    await expect(page.getByText('60번째 문단이에요.')).toBeVisible();
    await waitForAppReady(page);
    const appBar = page.getByTestId('mobile-app-bar');
    await expect(appBar).toHaveCSS('background-color', TRANSPARENT);

    // 댓글이 늦게 와 본문이 길어질 수 있어, 바닥에 닿을 때까지 다시 내린다.
    await expect
      .poll(() =>
        page.evaluate(() => {
          window.scrollTo(0, document.documentElement.scrollHeight);
          return Math.ceil(window.scrollY + window.innerHeight) >= document.documentElement.scrollHeight;
        }),
      )
      .toBe(true);

    await expect(appBar).toHaveCSS('background-color', DARK_CARD);
    const lastContentBottom = await page
      .getByTestId('app-shell-content')
      .evaluate((content) => content.lastElementChild?.getBoundingClientRect().bottom ?? 0);
    const tabBarTop = (await tabBar(page).boundingBox())?.y ?? 0;
    // 소수점 아래 배치 오차(0.3px 등)는 겹침으로 보지 않는다.
    expect(Math.round(lastContentBottom)).toBeLessThanOrEqual(Math.round(tabBarTop));
  });

  test('Tab 키로 하단 탭 6개에 닿고 포커스 링이 보인다', async ({ context, page }) => {
    await loginAsMember(context, createUniqueName('김디비'));
    await page.goto('/search');
    await waitForAppReady(page);
    await expect(tabBar(page).getByRole('link')).toHaveCount(6);

    await expectTabReachesWithFocusRing(page, await tabBar(page).getByRole('link').all(), 15);
  });

  test('360px와 390px에서 어느 화면도 가로로 넘치지 않는다', async ({ browser, context, page }) => {
    await loginAsMember(context, createUniqueName('김디비'));
    const myUserId = await getMyUserId(context);
    const title = createUniqueName('화면보다 긴 주소와 코드가 있는 글');
    const longUrl = `https://example.com/${'very-long-path-'.repeat(10)}`;
    const content = `${longUrl}\n\n\`\`\`\n${'const wide = 1; '.repeat(20)}\n\`\`\`\n\n| ${'긴 표의 제목 | '.repeat(8)}\n|${'---|'.repeat(8)}`;
    const postId = await publishPost(context, { title, content, tags: [createUniqueName('e2e')] });
    const draftTitle = createUniqueName('임시 저장한 글');
    await requestApi(context, 'POST', '/api/posts', { status: 'DRAFT', title: draftTitle, content: longUrl });
    const followerName = createUniqueName('박자바');
    const followerContext = await browser.newContext();
    await loginAsMember(followerContext, followerName);
    await followUser(followerContext, myUserId);
    await followerContext.close();

    // 화면마다 늦게 오는 내용이 보인 뒤에 폭을 잰다.
    const screens = [
      // 병렬로 발행한 글에 밀려도 홈과 긴 글이 있는 목록의 폭을 각각 확인한다.
      { path: '/posts', loadedText: /방금 전|분 전/ },
      { path: `/posts?authorId=${myUserId}`, loadedText: title },
      { path: `/posts/${postId}`, loadedText: longUrl },
      { path: `/users/${myUserId}`, loadedText: title },
      { path: `/search?query=${encodeURIComponent(title)}`, loadedText: title },
      { path: '/write/drafts', loadedText: draftTitle },
      { path: '/activity', loadedText: followerName },
    ];
    for (const width of [360, 390]) {
      await page.setViewportSize({ width, height: 844 });
      for (const { path, loadedText } of screens) {
        await page.goto(path);
        await waitForAppReady(page);
        await expect(page.getByText(loadedText).first()).toBeVisible();

        const documentWidth = await page.evaluate(() => document.documentElement.scrollWidth);
        expect.soft(documentWidth, `${width}px의 ${path}`).toBeLessThanOrEqual(width);
      }
    }
  });
});
