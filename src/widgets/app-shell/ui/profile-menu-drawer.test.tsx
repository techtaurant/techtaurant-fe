import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { getMeQueryKey, getMyBannedUsersQueryKey } from '@/entities/user';
import type { UserResponse } from '@/shared/api/generated';
import { stubViewportWidth } from '@/shared/lib/stub-viewport-width';
import { ModalProvider } from '@/shared/ui/modal';
import { ThemeProvider } from '@/shared/ui/theme-provider';
import { Toaster } from '@/shared/ui/toast';
import { ProfileMenu } from '@/widgets/app-shell/ui/profile-menu';
import { ProfileMenuDrawer } from '@/widgets/app-shell/ui/profile-menu-drawer';

jest.mock('next/navigation', () => ({ usePathname: () => '/posts' }));

const me: UserResponse = {
  id: 'my-id',
  name: '압록희',
  handle: 'amnokhee',
  email: 'me@example.com',
  profileImageUrl: '',
};

const renderBothMenus = () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  queryClient.setQueryData(getMeQueryKey(), { data: me });
  queryClient.setQueryData(getMyBannedUsersQueryKey(), { data: [] });
  render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <ModalProvider>
          <ProfileMenu user={me} trigger={<button type="button">데스크톱 메뉴</button>} side="top" align="start" />
          <ProfileMenuDrawer user={me} />
          <Toaster />
        </ModalProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  );
};

const openDrawer = async () => {
  const user = userEvent.setup();
  renderBothMenus();
  const menuButton = screen.getByRole('button', { name: '내 프로필 메뉴' });
  await user.click(menuButton);

  return { drawer: await screen.findByRole('dialog', { name: '내 프로필 메뉴' }), menuButton, user };
};

const describeGroups = (menu: HTMLElement, itemSelector: string) =>
  within(menu)
    .getAllByRole('group')
    .flatMap((group) => {
      const labelId = group.getAttribute('aria-labelledby');
      const items = [...group.querySelectorAll(itemSelector)].map((item) => item.textContent);
      return labelId ? [{ label: document.getElementById(labelId)?.textContent, items }] : [];
    });

describe('프로필 메뉴 시트', () => {
  const originalFetch = global.fetch;

  beforeAll(() => {
    // Base UI는 메뉴 항목을 고를 때 PointerEvent를 만드는데 jsdom에는 PointerEvent가 없다.
    Object.defineProperty(window, 'PointerEvent', { configurable: true, value: MouseEvent });
  });

  beforeEach(() => {
    stubViewportWidth(390);
    localStorage.clear();
    global.fetch = jest.fn().mockRejectedValue(new TypeError('Failed to fetch'));
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('데스크톱 메뉴와 묶음, 항목의 이름과 순서가 같고, 머리에 이름과 "@아이디"가 있다', async () => {
    const user = userEvent.setup();
    renderBothMenus();
    await user.click(screen.getByRole('button', { name: '데스크톱 메뉴' }));
    const desktopMenu = await screen.findByRole('menu');
    const desktopGroups = describeGroups(desktopMenu, '[role^="menuitem"]');
    expect(desktopGroups.map(({ label }) => label)).toEqual(['내 콘텐츠', '화면 모드', '계정']);
    await user.keyboard('{Escape}');
    await waitFor(() => expect(desktopMenu).not.toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: '내 프로필 메뉴' }));

    const drawer = await screen.findByRole('dialog', { name: '내 프로필 메뉴' });
    expect(describeGroups(drawer, 'a, button')).toEqual(desktopGroups);
    expect(within(drawer).getByText(me.name)).toBeInTheDocument();
    expect(within(drawer).getByText('@amnokhee')).toBeInTheDocument();
  });

  it('"내 프로필"은 내 프로필로 가는 링크이고, 누르면 시트가 닫힌다', async () => {
    const { drawer } = await openDrawer();
    const profileLink = within(drawer).getByRole('link', { name: '내 프로필' });
    expect(profileLink).toHaveAttribute('href', '/users/my-id');
    // jsdom은 화면을 옮기지 못해 오류를 남기므로 이동만 막는다.
    drawer.addEventListener('click', (event) => event.preventDefault());

    fireEvent.click(profileLink);

    await waitFor(() => expect(drawer).not.toBeInTheDocument());
  });

  it('"화면 모드"에서 "라이트"를 누르면 "라이트"만 눌린 상태가 되고 시트는 열려 있다', async () => {
    const { drawer, user } = await openDrawer();
    const themeGroup = within(within(drawer).getByRole('group', { name: '화면 모드' }));
    expect(themeGroup.getByRole('button', { pressed: true })).not.toHaveTextContent('라이트');

    await user.click(themeGroup.getByRole('button', { name: '라이트' }));

    expect(themeGroup.getAllByRole('button', { pressed: true }).map((button) => button.textContent)).toEqual([
      '라이트',
    ]);
    expect(localStorage.getItem('theme')).toBe('light');
    expect(drawer).toBeInTheDocument();
  });

  it.each(['언어', '차단한 계정'])(
    '"%s"을(를) 누르면 시트가 닫히고 그 창이 열리며, 창을 Esc로 닫으면 메뉴 버튼에 포커스가 있다',
    async (itemName) => {
      const { drawer, menuButton, user } = await openDrawer();

      await user.click(within(drawer).getByRole('button', { name: itemName }));

      const dialog = await screen.findByRole('dialog', { name: itemName });
      await waitFor(() => expect(drawer).not.toBeInTheDocument());
      await waitFor(() => expect(dialog).toContainElement(document.activeElement as HTMLElement));

      await user.keyboard('{Escape}');

      await waitFor(() => expect(dialog).not.toBeInTheDocument());
      await waitFor(() => expect(menuButton).toHaveFocus());
    },
  );

  it('"프로필 편집"을 누르면 시트가 닫히고 "프로필 변경" 창이 열리며, 창을 닫으면 메뉴 버튼에 포커스가 있다', async () => {
    const { drawer, menuButton, user } = await openDrawer();

    await user.click(within(drawer).getByRole('button', { name: '프로필 편집' }));

    expect(await screen.findByText('프로필 변경')).toBeInTheDocument();
    await waitFor(() => expect(drawer).not.toBeInTheDocument());

    await user.click(screen.getByRole('textbox'));
    await user.click(screen.getByRole('button', { name: '취소' }));

    expect(screen.queryByText('프로필 변경')).not.toBeInTheDocument();
    await waitFor(() => expect(menuButton).toHaveFocus());
  });

  it('로그아웃하지 못하면 시트가 닫히고 토스트로 알린다', async () => {
    const { drawer, user } = await openDrawer();

    await user.click(within(drawer).getByRole('button', { name: '로그아웃' }));

    expect(await screen.findByText('로그아웃하지 못했어요. 잠시 후 다시 시도해 주세요.')).toBeInTheDocument();
    await waitFor(() => expect(drawer).not.toBeInTheDocument());
  });

  it('Esc를 누르면 시트가 닫히고 메뉴 버튼에 포커스가 있다', async () => {
    const { drawer, menuButton, user } = await openDrawer();

    await user.keyboard('{Escape}');

    await waitFor(() => expect(drawer).not.toBeInTheDocument());
    await waitFor(() => expect(menuButton).toHaveFocus());
  });
});
