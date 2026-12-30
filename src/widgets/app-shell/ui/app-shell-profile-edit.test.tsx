import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { usePathname } from 'next/navigation';

import { getQueryClient, ReactQueryProvider } from '@/shared/api/react-query-provider';
import { stubViewportWidth } from '@/shared/lib/stub-viewport-width';
import { ThemeProvider } from '@/shared/ui/theme-provider';
import { toast, Toaster } from '@/shared/ui/toast';
import { TooltipProvider } from '@/shared/ui/tooltip';
import { AppShell } from '@/widgets/app-shell/ui/app-shell';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
  usePathname: jest.fn(),
  useSearchParams: () => new URLSearchParams(),
}));

const DATA_BY_PATH: Record<string, unknown> = {
  '/api/users/me': { id: 'my-id', name: '압록희', handle: 'amnokhee', email: 'me@example.com', profileImageUrl: '' },
  '/api/notifications/unread-count': { unreadCount: 0 },
};

const createResponse = (status: number, data: unknown = null) =>
  ({
    ok: status < 400,
    status,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ status, message: '', data }),
  }) as Response;

const saveMe = jest.fn<Promise<Response>, []>();

// 화면이나 폭이 바뀐 뒤 셸을 다시 그리게 하려면 rerender마다 새 요소를 넘겨야 한다.
const createAppShell = () => (
  <ReactQueryProvider>
    <ThemeProvider>
      <TooltipProvider>
        <AppShell>본문</AppShell>
        <Toaster />
      </TooltipProvider>
    </ThemeProvider>
  </ReactQueryProvider>
);

const DESKTOP = { width: 1440, menuButtonName: '압록희 내 프로필', menuRole: 'menu', itemRole: 'menuitem' };
const MOBILE = { width: 390, menuButtonName: '내 프로필 메뉴', menuRole: 'dialog', itemRole: 'button' };

const openEditorFromMenu = async ({ width, menuButtonName, menuRole, itemRole }: typeof DESKTOP) => {
  const user = userEvent.setup();
  stubViewportWidth(width);
  jest.mocked(usePathname).mockReturnValue('/posts');
  const { rerender } = render(createAppShell());
  const menuButton = await screen.findByRole('button', { name: menuButtonName });
  await user.click(menuButton);
  const menu = await screen.findByRole(menuRole);
  await user.click(within(menu).getByRole(itemRole, { name: '프로필 편집' }));
  await waitFor(() => expect(menu).not.toBeInTheDocument());

  return {
    user,
    menuButton,
    moveToSearch: () => {
      jest.mocked(usePathname).mockReturnValue('/search');
      rerender(createAppShell());
    },
    resizeTo: (nextWidth: number) => {
      stubViewportWidth(nextWidth);
      rerender(createAppShell());
    },
  };
};

const findEditor = async () => within(await screen.findByRole('dialog', { name: '프로필 편집' }));

const typeInNameInput = async (user: ReturnType<typeof userEvent.setup>) => {
  const nameInput = (await findEditor()).getByRole('textbox', { name: '이름' });
  await waitFor(() => expect(nameInput).toHaveFocus());
  await user.keyboard('2');
  expect(nameInput).toHaveValue('압록희2');
};

describe('프로필 메뉴에서 연 프로필 편집 창', () => {
  const originalFetch = global.fetch;

  beforeAll(() => {
    // Base UI는 메뉴 항목을 고를 때 PointerEvent를 만드는데 jsdom에는 PointerEvent가 없다.
    Object.defineProperty(window, 'PointerEvent', { configurable: true, value: MouseEvent });
  });

  beforeEach(() => {
    saveMe.mockReset();
    global.fetch = async (input, init) =>
      init?.method === 'PATCH' ? saveMe() : createResponse(200, DATA_BY_PATH[new URL(String(input)).pathname]);
  });

  afterEach(() => {
    toast.dismiss();
    getQueryClient().clear();
    global.fetch = originalFetch;
  });

  describe.each([DESKTOP, MOBILE])('폭 $width의 화면', (screenSize) => {
    it('메뉴가 닫히며 소개 칸이 있는 창이 열려 이름을 바로 쓸 수 있고, Esc로 닫으면 메뉴를 연 버튼에 포커스가 있다', async () => {
      const { user, menuButton } = await openEditorFromMenu(screenSize);
      expect((await findEditor()).getByRole('textbox', { name: '소개' })).toBeInTheDocument();
      await typeInNameInput(user);

      await user.keyboard('{Escape}');

      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      await waitFor(() => expect(menuButton).toHaveFocus());
    });

    it('화면을 옮겨도 창과 쓰던 값이 남는다', async () => {
      const { user, moveToSearch } = await openEditorFromMenu(screenSize);
      await typeInNameInput(user);

      moveToSearch();

      expect((await findEditor()).getByRole('textbox', { name: '이름' })).toHaveValue('압록희2');
    });
  });

  it('1440px에서 저장하는 동안 화면을 옮겨도, 저장하지 못하면 토스트로 알리고 쓰던 값이 남는다', async () => {
    const { promise, resolve: respondToSave } = Promise.withResolvers<Response>();
    saveMe.mockReturnValue(promise);
    const { user, moveToSearch } = await openEditorFromMenu(DESKTOP);
    await typeInNameInput(user);
    await user.click((await findEditor()).getByRole('button', { name: '저장' }));
    moveToSearch();

    await act(async () => respondToSave(createResponse(500)));

    expect(await screen.findByText('프로필을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.')).toBeInTheDocument();
    expect((await findEditor()).getByRole('textbox', { name: '이름' })).toHaveValue('압록희2');
  });

  it('1440px에서 연 채 폭을 390px로 줄여도 쓰던 값이 남는다', async () => {
    const { user, resizeTo } = await openEditorFromMenu(DESKTOP);
    await typeInNameInput(user);

    resizeTo(390);

    expect((await findEditor()).getByRole('textbox', { name: '이름' })).toHaveValue('압록희2');
  });
});
