import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { getMeQueryKey, getMyBannedUsersQueryKey } from '@/entities/user';
import type { UserBanListItemResponse, UserResponse } from '@/shared/api/generated';
import { stubViewportWidth } from '@/shared/lib/stub-viewport-width';
import { ThemeProvider } from '@/shared/ui/theme-provider';
import { Toaster } from '@/shared/ui/toast';
import { ProfileMenu } from '@/widgets/app-shell/ui/profile-menu';

const me: UserResponse = {
  id: 'my-id',
  name: '압록희',
  handle: 'amnokhee',
  email: 'me@example.com',
  profileImageUrl: '',
};
const bannedUser: UserBanListItemResponse = {
  userId: 'banned-id',
  name: '차단된 두리',
  handle: 'duri',
  bannedAt: '2026-12-25T01:52:00Z',
};

const createQueryClient = () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  queryClient.setQueryData(getMeQueryKey(), { data: me });
  queryClient.setQueryData(getMyBannedUsersQueryKey(), { data: [bannedUser] });

  return queryClient;
};

const openProfileMenu = async (queryClient = createQueryClient()) => {
  const user = userEvent.setup();
  const onProfileEditOpen = jest.fn();
  render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <ProfileMenu
          user={me}
          trigger={<button type="button">메뉴 열기</button>}
          side="bottom"
          align="end"
          onProfileEditOpen={onProfileEditOpen}
        />
        <Toaster />
      </ThemeProvider>
    </QueryClientProvider>,
  );
  const trigger = screen.getByRole('button', { name: '메뉴 열기' });

  await user.click(trigger);

  return { menu: await screen.findByRole('menu'), onProfileEditOpen, trigger, user };
};

const fetchMock = jest.fn<Promise<Response>, Parameters<typeof fetch>>();

const respondWithNoBannedUsers = async () =>
  ({
    ok: true,
    status: 200,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ status: 200, message: '', data: [] }),
  }) as unknown as Response;

const getUnbanRequestPaths = () =>
  fetchMock.mock.calls
    .filter(([, options]) => options?.method === 'DELETE')
    .map(([input]) => new URL(String(input)).pathname);

const getGroupNames = (menu: HTMLElement) =>
  within(menu)
    .getAllByRole('group')
    .map((group) => group.getAttribute('aria-labelledby'))
    .flatMap((labelId) => (labelId ? [document.getElementById(labelId)?.textContent] : []));

const getPressedLanguages = (languageDialog: HTMLElement) =>
  within(languageDialog)
    .getAllByRole('button', { pressed: true })
    .map((button) => button.textContent);

describe('프로필 메뉴', () => {
  const originalFetch = global.fetch;

  beforeAll(() => {
    // Base UI는 메뉴 항목을 고를 때 PointerEvent를 만드는데 jsdom에는 PointerEvent가 없다.
    Object.defineProperty(window, 'PointerEvent', { configurable: true, value: MouseEvent });
  });

  beforeEach(() => {
    stubViewportWidth(1440);
    localStorage.clear();
    document.cookie = 'locale=; path=/; max-age=0';
    fetchMock.mockReset().mockImplementation(respondWithNoBannedUsers);
    global.fetch = fetchMock;
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('묶음이 "내 콘텐츠", "도구", "화면 모드", "계정" 순서이고, 내 프로필과 임시 저장 목록으로 갈 수 있다', async () => {
    const { menu } = await openProfileMenu();

    expect(getGroupNames(menu)).toEqual(['내 콘텐츠', '도구', '화면 모드', '계정']);
    expect(within(menu).getByRole('menuitem', { name: '내 프로필' })).toHaveAttribute('href', '/users/my-id');
    expect(within(menu).getByRole('menuitem', { name: '임시 저장 글' })).toHaveAttribute('href', '/write/drafts');
  });

  it('도구의 조직 만들기는 새 조직을 만드는 화면으로 간다', async () => {
    const { menu } = await openProfileMenu();
    const tools = within(menu).getByRole('group', { name: '도구' });
    expect(within(tools).getByRole('menuitem', { name: '조직 만들기' })).toHaveAttribute('href', '/orgs/new');
  });

  it('도구에서 에이전트와 토큰 화면으로 갈 수 있다', async () => {
    const { menu } = await openProfileMenu();
    const tools = within(menu).getByRole('group', { name: '도구' });

    expect(within(tools).getByRole('menuitem', { name: '에이전트와 토큰' })).toHaveAttribute('href', '/agents');
  });

  it('머리에 이름과 "@아이디"를 보이고 이메일은 보이지 않는다', async () => {
    const { menu } = await openProfileMenu();

    expect(within(menu).getByText(me.name)).toBeInTheDocument();
    expect(within(menu).getByText('@amnokhee')).toBeInTheDocument();
    expect(within(menu).queryByText(me.email)).not.toBeInTheDocument();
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

  it('"계정" 묶음은 "프로필 편집", "언어", "차단한 계정", "로그아웃" 순서다', async () => {
    const { menu } = await openProfileMenu();

    const accountGroup = within(menu).getByRole('group', { name: '계정' });
    const accountItems = within(accountGroup).getAllByRole('menuitem');
    expect(accountItems.map((item) => item.textContent)).toEqual(['프로필 편집', '언어', '차단한 계정', '로그아웃']);
  });

  it('"프로필 편집"을 누르면 메뉴가 닫히고 편집 창을 열라고 알린다', async () => {
    const { menu, onProfileEditOpen, user } = await openProfileMenu();

    await user.click(within(menu).getByRole('menuitem', { name: '프로필 편집' }));

    expect(onProfileEditOpen).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(menu).not.toBeInTheDocument());
  });

  it('"차단한 계정"을 누르면 차단한 사람의 이름이 있는 창이 열린다', async () => {
    const { menu, user } = await openProfileMenu();

    await user.click(within(menu).getByRole('menuitem', { name: '차단한 계정' }));

    const bannedUsersDialog = await screen.findByRole('dialog', { name: '차단한 계정' });
    expect(within(bannedUsersDialog).getByText(bannedUser.name)).toBeInTheDocument();
  });

  it('키보드로 "차단한 계정"을 열면 "차단 해제"에 포커스가 없고, Enter를 이어 눌러도 차단을 풀지 않는다', async () => {
    const { menu, user } = await openProfileMenu();
    await user.keyboard('{End}{ArrowUp}');
    expect(within(menu).getByRole('menuitem', { name: '차단한 계정' })).toHaveFocus();

    await user.keyboard('{Enter}');

    const bannedUsersDialog = await screen.findByRole('dialog', { name: '차단한 계정' });
    await waitFor(() => expect(bannedUsersDialog).toContainElement(document.activeElement as HTMLElement));
    expect(within(bannedUsersDialog).getByRole('button', { name: '차단 해제' })).not.toHaveFocus();

    await user.keyboard('{Enter}');

    expect(getUnbanRequestPaths()).toEqual([]);
  });

  it('"차단 해제"를 누르면 차단을 풀고, 차단한 사람이 없으면 "차단한 계정이 없어요"를 보인다', async () => {
    const { menu, user } = await openProfileMenu();
    await user.click(within(menu).getByRole('menuitem', { name: '차단한 계정' }));
    const bannedUsersDialog = await screen.findByRole('dialog', { name: '차단한 계정' });

    await user.click(within(bannedUsersDialog).getByRole('button', { name: '차단 해제' }));

    expect(await within(bannedUsersDialog).findByText('차단한 계정이 없어요')).toBeInTheDocument();
    expect(within(bannedUsersDialog).queryByText(bannedUser.name)).not.toBeInTheDocument();
    expect(getUnbanRequestPaths()).toEqual([`/api/users/${bannedUser.userId}/ban`]);
  });

  it('차단을 해제하지 못하면 토스트로 알리고, 그 사람은 목록에 남아 있다', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    const { menu, user } = await openProfileMenu();
    await user.click(within(menu).getByRole('menuitem', { name: '차단한 계정' }));
    const bannedUsersDialog = await screen.findByRole('dialog', { name: '차단한 계정' });

    await user.click(within(bannedUsersDialog).getByRole('button', { name: '차단 해제' }));

    expect(await screen.findByText('차단을 해제하지 못했어요. 잠시 후 다시 시도해 주세요.')).toBeInTheDocument();
    expect(within(bannedUsersDialog).getByText(bannedUser.name)).toBeInTheDocument();
  });

  it('차단한 계정을 불러오지 못하면 없다고 하지 않고, "다시 시도"를 누르면 다시 불러온다', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    const queryClient = createQueryClient();
    queryClient.removeQueries({ queryKey: getMyBannedUsersQueryKey() });
    const { menu, user } = await openProfileMenu(queryClient);
    await user.click(within(menu).getByRole('menuitem', { name: '차단한 계정' }));
    const bannedUsersDialog = await screen.findByRole('dialog', { name: '차단한 계정' });
    expect(await within(bannedUsersDialog).findByText('차단한 계정을 불러오지 못했어요.')).toBeInTheDocument();
    expect(within(bannedUsersDialog).queryByText('차단한 계정이 없어요')).not.toBeInTheDocument();

    fetchMock.mockImplementation(respondWithNoBannedUsers);
    await user.click(within(bannedUsersDialog).getByRole('button', { name: '다시 시도' }));

    expect(await within(bannedUsersDialog).findByText('차단한 계정이 없어요')).toBeInTheDocument();
  });

  it('언어를 고른 적이 없으면 한국어가 눌려 있고, "English"를 누르면 English만 눌린 채 저장된다', async () => {
    const { menu, user } = await openProfileMenu();
    await user.click(within(menu).getByRole('menuitem', { name: '언어' }));
    const languageDialog = await screen.findByRole('dialog', { name: '언어' });
    expect(languageDialog).toHaveAccessibleDescription('알림 문구에 쓸 언어예요. 화면의 글자는 한국어로 보여요.');
    expect(getPressedLanguages(languageDialog)).toEqual(['한국어']);

    await user.click(within(languageDialog).getByRole('button', { name: 'English' }));

    expect(getPressedLanguages(languageDialog)).toEqual(['English']);
    expect(document.cookie).toBe('locale=en');
  });

  it('언어 창에서 Enter를 눌러도 메뉴가 다시 열리지 않고, 창을 닫으면 메뉴를 연 버튼에 포커스가 있다', async () => {
    const { menu, trigger, user } = await openProfileMenu();
    await user.click(within(menu).getByRole('menuitem', { name: '언어' }));
    const languageDialog = await screen.findByRole('dialog', { name: '언어' });
    await waitFor(() => expect(menu).not.toBeInTheDocument());
    await waitFor(() => expect(languageDialog).toContainElement(document.activeElement as HTMLElement));

    await user.keyboard('{Enter}');

    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(languageDialog).toBeInTheDocument();

    await user.keyboard('{Escape}');

    await waitFor(() => expect(languageDialog).not.toBeInTheDocument());
    await waitFor(() => expect(trigger).toHaveFocus());
  });
});
