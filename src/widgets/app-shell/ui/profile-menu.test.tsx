import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { UserResponse } from '@/shared/api/generated';
import { stubViewportWidth } from '@/shared/lib/stub-viewport-width';
import { ThemeProvider } from '@/shared/ui/theme-provider';
import { Toaster } from '@/shared/ui/toast';
import { ProfileMenu } from '@/widgets/app-shell/ui/profile-menu';

const me: UserResponse = { id: 'my-id', name: '압록희', email: 'me@example.com', profileImageUrl: '' };

const openProfileMenu = async () => {
  const user = userEvent.setup();
  render(
    <ThemeProvider>
      <ProfileMenu user={me} trigger={<button type="button">메뉴 열기</button>} side="bottom" align="end" />
      <Toaster />
    </ThemeProvider>,
  );
  const trigger = screen.getByRole('button', { name: '메뉴 열기' });

  await user.click(trigger);

  return { menu: await screen.findByRole('menu'), trigger, user };
};

const getGroupNames = (menu: HTMLElement) =>
  within(menu)
    .getAllByRole('group')
    .map((group) => group.getAttribute('aria-labelledby'))
    .flatMap((labelId) => (labelId ? [document.getElementById(labelId)?.textContent] : []));

describe('프로필 메뉴', () => {
  const originalFetch = global.fetch;

  beforeAll(() => {
    // Base UI는 메뉴 항목을 고를 때 PointerEvent를 만드는데 jsdom에는 PointerEvent가 없다.
    Object.defineProperty(window, 'PointerEvent', { configurable: true, value: MouseEvent });
  });

  beforeEach(() => {
    stubViewportWidth(1440);
    localStorage.clear();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('묶음이 "내 콘텐츠", "화면 모드", "계정" 순서이고, 내 프로필과 임시 저장 목록으로 갈 수 있다', async () => {
    const { menu } = await openProfileMenu();

    expect(getGroupNames(menu)).toEqual(['내 콘텐츠', '화면 모드', '계정']);
    expect(within(menu).getByRole('menuitem', { name: '내 프로필' })).toHaveAttribute('href', '/users/my-id');
    expect(within(menu).getByRole('menuitem', { name: '임시 저장 글' })).toHaveAttribute('href', '/write/drafts');
  });

  it('"라이트"를 누르면 라이트가 골라져 저장되고 메뉴는 열려 있다', async () => {
    const { menu, trigger, user } = await openProfileMenu();
    const lightItem = within(menu).getByRole('menuitemradio', { name: '라이트' });
    expect(lightItem).not.toBeChecked();

    await user.click(lightItem);

    expect(lightItem).toBeChecked();
    expect(localStorage.getItem('theme')).toBe('light');
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(menu).toBeInTheDocument();
  });

  it('Esc를 누르면 메뉴가 닫히고 여는 버튼에 포커스가 있다', async () => {
    const { menu, trigger, user } = await openProfileMenu();

    await user.keyboard('{Escape}');

    await waitFor(() => expect(menu).not.toBeInTheDocument());
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it('로그아웃하지 못하면 토스트로 알린다', async () => {
    global.fetch = jest.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    const { menu, user } = await openProfileMenu();

    await user.click(within(menu).getByRole('menuitem', { name: '로그아웃' }));

    expect(await screen.findByText('로그아웃하지 못했어요. 잠시 후 다시 시도해 주세요.')).toBeInTheDocument();
  });
});
