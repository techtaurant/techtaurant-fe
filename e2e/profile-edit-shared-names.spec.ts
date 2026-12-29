import { expect, test } from '@playwright/test';

import { getMyUserId, loginAsMember } from './common/member';
import { createUniqueName } from './common/unique-name';

// 프로필 편집으로 바꾼 내 이름이 앱바의 내 프로필 메뉴 시트에도 보이는지 확인한다.
test.describe('편집한 내 이름 반영 모바일 390px', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('앱바의 내 프로필 메뉴 시트에 편집한 이름이 보인다', async ({ context, page }) => {
    const editedName = createUniqueName('로키');
    await loginAsMember(context, createUniqueName('김디비'));
    await page.goto(`/users/${await getMyUserId(context)}`);
    await page.getByRole('button', { name: '프로필 편집' }).click();
    const editor = page.getByRole('dialog', { name: '프로필 편집' });
    await editor.getByRole('textbox', { name: '이름' }).fill(editedName);
    await editor.getByRole('button', { name: '저장' }).click();
    await expect(editor).toBeHidden();

    await page.getByRole('button', { name: '내 프로필 메뉴' }).click();

    await expect(page.getByRole('dialog', { name: '내 프로필 메뉴' })).toContainText(editedName);
  });
});
