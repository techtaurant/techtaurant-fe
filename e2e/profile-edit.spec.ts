import { type BrowserContext, expect, type Locator, type Page, test } from '@playwright/test';

import { getMyUserId, loginAsMember } from './common/member';
import { createUniqueName } from './common/unique-name';

const BRAND_GREEN = 'rgb(30, 215, 96)';
const EDITED_BIO = '커뮤니티를 만드는 중';
const EMPTY_NAME_REASON = '이름을 입력해 주세요.';

function profileEditor(page: Page) {
  return page.getByRole('dialog', { name: '프로필 편집' });
}

function profileHeading(page: Page) {
  return page.getByTestId('app-shell-content').getByRole('heading', { level: 1 });
}

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error('요소가 화면에 없다');
  return box;
}

async function countGreenFilledElements(container: Locator) {
  return container.evaluate(
    (element, green) =>
      [element, ...element.querySelectorAll('*')].filter((node) => getComputedStyle(node).backgroundColor === green)
        .length,
    BRAND_GREEN,
  );
}

// 새 회원으로 로그인해 자기 프로필에서 편집 창을 열고, 그 회원의 이름을 돌려준다.
async function openMyProfileEditor(context: BrowserContext, page: Page): Promise<string> {
  const myName = createUniqueName('김디비');
  await loginAsMember(context, myName);
  await page.goto(`/users/${await getMyUserId(context)}`);
  await page.getByRole('button', { name: '프로필 편집' }).click();
  await expect(profileEditor(page)).toBeVisible();
  return myName;
}

async function saveProfile(page: Page, name: string, bio: string) {
  const editor = profileEditor(page);
  await editor.getByRole('textbox', { name: '이름' }).fill(name);
  await editor.getByRole('textbox', { name: '소개' }).fill(bio);
  await editor.getByRole('button', { name: '저장' }).click();
  await expect(editor).toBeHidden();
}

test.describe('프로필 편집 데스크톱 1440px', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('600px 다이얼로그에서 이름과 소개를 저장하면 프로필 머리에 반영되고 새로고침해도 남는다', async ({
    context,
    page,
  }) => {
    const myName = await openMyProfileEditor(context, page);
    const editedName = createUniqueName('로키');
    const editor = profileEditor(page);
    await expect(editor.getByRole('textbox', { name: '이름' })).toBeFocused();
    await expect(editor.getByRole('textbox', { name: '이름' })).toHaveValue(myName);
    await expect(editor.getByRole('textbox', { name: '소개' })).toHaveValue('');
    // 다이얼로그는 살짝 커지며 나타나므로 애니메이션이 끝날 때까지 기다린 뒤 잰다.
    await expect.poll(async () => (await boxOf(editor)).width).toBe(600);

    await saveProfile(page, ` ${editedName} `, EDITED_BIO);

    await expect(page.getByText('프로필을 저장했어요')).toBeVisible();
    await expect(profileHeading(page)).toHaveText(editedName);
    await expect(page.getByText(EDITED_BIO)).toBeVisible();
    await expect(page.getByRole('button', { name: new RegExp(`${editedName}\\s*내 프로필`) })).toBeVisible();

    await page.reload();
    await expect(profileHeading(page)).toHaveText(editedName);
    await expect(page.getByText(EDITED_BIO)).toBeVisible();
  });

  test('이름을 비우면 이유가 보이고 저장할 수 없으며, 다이얼로그의 그린 채움은 저장 버튼 하나다', async ({
    context,
    page,
  }) => {
    const myName = await openMyProfileEditor(context, page);
    const editor = profileEditor(page);
    expect(await countGreenFilledElements(editor)).toBe(1);
    expect(await countGreenFilledElements(page.getByTestId('app-shell-content'))).toBe(0);

    await editor.getByRole('textbox', { name: '이름' }).fill('  ');

    await expect(editor.getByRole('alert')).toHaveText(EMPTY_NAME_REASON);
    await expect(editor.getByRole('button', { name: '저장' })).toBeDisabled();
    await editor.getByRole('textbox', { name: '이름' }).press('Enter');
    await expect(editor).toBeVisible();
    await page.reload();
    await expect(profileHeading(page)).toHaveText(myName);
  });

  test('취소하면 고친 값을 버린다', async ({ context, page }) => {
    const myName = await openMyProfileEditor(context, page);
    await profileEditor(page).getByRole('textbox', { name: '이름' }).fill('버릴 이름');

    await profileEditor(page).getByRole('button', { name: '취소' }).click();

    await expect(profileEditor(page)).toBeHidden();
    await expect(profileHeading(page)).toHaveText(myName);
    const openEditorButton = page.getByRole('button', { name: '프로필 편집' });
    await expect(openEditorButton).toBeFocused();
    await openEditorButton.click();
    await expect(profileEditor(page).getByRole('textbox', { name: '이름' })).toHaveValue(myName);
  });
});

test.describe('프로필 편집 모바일 390px', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('전체 화면 시트로 열리고 저장 버튼은 오른쪽 위에 있으며, 저장하면 프로필 머리에 반영된다', async ({
    context,
    page,
  }) => {
    await openMyProfileEditor(context, page);
    const editedName = createUniqueName('로키');
    const editor = profileEditor(page);
    const saveButton = editor.getByRole('button', { name: '저장' });

    // 시트가 아래에서 다 올라올 때까지 기다린 뒤 잰다.
    await expect.poll(async () => (await boxOf(editor)).y).toBe(0);
    const editorBox = await boxOf(editor);
    expect(editorBox.height).toBe(844);
    expect(editorBox.width).toBe(390);
    const saveBox = await boxOf(saveButton);
    expect(saveBox.y + saveBox.height).toBeLessThan(100);
    expect(390 - (saveBox.x + saveBox.width)).toBeLessThanOrEqual(16);
    expect(saveBox.height).toBe(48);
    expect((await boxOf(editor.getByRole('textbox', { name: '이름' }))).height).toBeGreaterThanOrEqual(44);
    expect(await countGreenFilledElements(editor)).toBe(1);

    await saveProfile(page, editedName, EDITED_BIO);

    await expect(profileHeading(page)).toHaveText(editedName);
    await expect(page.getByText(EDITED_BIO)).toBeVisible();
  });
});
