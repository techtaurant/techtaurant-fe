import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

import { useGetOrganization } from '@/entities/organization';
import { createOrganization } from '@/entities/organization/testing/create-organization';
import { startGoogleLogin, useGetMe } from '@/entities/user';
import { OrganizationFollowButton } from '@/features/organization-follow/ui/organization-follow-button';
import { stubViewportWidth } from '@/shared/lib/stub-viewport-width';
import { toast, Toaster } from '@/shared/ui/toast';

jest.mock('@/entities/user/api/use-get-me', () => ({ useGetMe: jest.fn() }));
jest.mock('@/entities/user/lib/start-google-login', () => ({ startGoogleLogin: jest.fn() }));

const ORGANIZATION_PATH = '/open-api/organizations/org-1';
const FOLLOW_PATH = '/api/organizations/org-1/follow';
const FOLLOWED_TOAST = '운영 DB 길드 팔로우를 시작했어요. 새 글이 팔로잉 피드에 보여요';

const originalFetch = global.fetch;
const readOrganization = jest.fn<Promise<Response>, []>();
const changeFollow = jest.fn<Promise<Response>, [method?: string]>();

const respondWith = (data: unknown) =>
  ({
    ok: true,
    status: 200,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ data }),
  }) as unknown as Response;
const respondWithFailure = () =>
  ({ ok: false, status: 500, json: async () => ({ status: 998, data: null, message: '실패' }) }) as unknown as Response;

const NOT_FOLLOWED = respondWith(createOrganization({ id: 'org-1', isFollowing: false, followerCount: 0 }));
const FOLLOWED = respondWith(createOrganization({ id: 'org-1', isFollowing: true, followerCount: 1 }));

const setMe = (me: { data?: { id: string }; isPending: boolean }) => {
  jest.mocked(useGetMe).mockReturnValue(me as ReturnType<typeof useGetMe>);
};

function OrganizationPage() {
  const { data: organization } = useGetOrganization('org-1');
  if (!organization) return null;

  return (
    <>
      <p>팔로워 {organization.followerCount}명</p>
      <OrganizationFollowButton
        organizationId={organization.id}
        organizationName={organization.name}
        isFollowing={organization.isFollowing}
      />
    </>
  );
}

const renderOrganizationPage = () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  const createScreen = (isPageOpen: boolean) => (
    <QueryClientProvider client={queryClient}>
      {isPageOpen && <OrganizationPage />}
      <Toaster />
    </QueryClientProvider>
  );
  const { rerender } = render(createScreen(true));

  return { leavePage: () => rerender(createScreen(false)), returnToPage: () => rerender(createScreen(true)) };
};

const expectPressable = (name: string) =>
  waitFor(() => expect(screen.getByRole('button', { name })).not.toHaveAttribute('aria-disabled', 'true'));

// 눌러서 요청이 나간다면 나갈 때까지 기다린다. 바로 세면 잘못 나간 요청을 놓친다.
const clickAndSettle = (button: HTMLElement) =>
  act(async () => {
    fireEvent.click(button);
  });

const findButton = (name: string) => screen.findByRole('button', { name });

describe('조직 팔로우 버튼', () => {
  beforeEach(() => {
    stubViewportWidth(1440);
    setMe({ data: { id: 'my-id' }, isPending: false });
    jest.mocked(startGoogleLogin).mockClear();
    readOrganization.mockReset().mockResolvedValueOnce(NOT_FOLLOWED).mockResolvedValue(FOLLOWED);
    changeFollow.mockReset().mockResolvedValue(respondWith(null));
    global.fetch = async (url, init) => {
      const { pathname } = new URL(String(url));
      if (pathname === ORGANIZATION_PATH) return readOrganization();
      if (pathname === FOLLOW_PATH) return changeFollow(init?.method);
      throw new Error(`뜻밖의 요청: ${pathname}`);
    };
  });

  afterEach(() => {
    // 토스트는 화면이 사라져도 남아, 치우지 않으면 다음 테스트의 화면에 다시 뜬다.
    toast.dismiss();
    global.fetch = originalFetch;
  });

  it('누르면 팔로우하고, 새 글을 어디서 보는지 알리며, 조직을 다시 읽어 버튼과 팔로워 수를 맞춘다', async () => {
    renderOrganizationPage();
    const button = await findButton('팔로우');
    expect(button).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(button);

    expect(await screen.findByText(FOLLOWED_TOAST)).toBeInTheDocument();
    expect(changeFollow.mock.calls).toEqual([['POST']]);
    expect(await findButton('팔로잉')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('팔로워 1명')).toBeInTheDocument();
  });

  it('팔로우한 조직에서 누르면 팔로우를 취소한다', async () => {
    readOrganization.mockReset().mockResolvedValueOnce(FOLLOWED).mockResolvedValue(NOT_FOLLOWED);
    renderOrganizationPage();
    const button = await findButton('팔로잉');
    expect(button).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(button);

    expect(await screen.findByText('운영 DB 길드 팔로우를 취소했어요')).toBeInTheDocument();
    expect(changeFollow.mock.calls).toEqual([['DELETE']]);
    expect(await findButton('팔로우')).toHaveAttribute('aria-pressed', 'false');
  });

  it.each([
    { situation: '로그인하지 않았으면 로그인을 시작한다', isPending: false, loginCount: 1 },
    { situation: '로그인을 확인하는 중이면 아무 일도 하지 않는다', isPending: true, loginCount: 0 },
  ])('팔로우를 부르지 않는다: $situation', async ({ isPending, loginCount }) => {
    setMe({ isPending });
    renderOrganizationPage();

    await clickAndSettle(await findButton('팔로우'));

    expect(startGoogleLogin).toHaveBeenCalledTimes(loginCount);
    expect(changeFollow).not.toHaveBeenCalled();
  });

  it.each([
    { organization: NOT_FOLLOWED, label: '팔로우', message: '팔로우하지 못했어요. 잠시 후 다시 시도해 주세요.' },
    { organization: FOLLOWED, label: '팔로잉', message: '팔로우를 취소하지 못했어요. 잠시 후 다시 시도해 주세요.' },
  ])('"$label"에서 실패하면 까닭을 알리고 버튼은 그대로다', async ({ organization, label, message }) => {
    readOrganization.mockReset().mockResolvedValue(organization);
    changeFollow.mockResolvedValue(respondWithFailure());
    renderOrganizationPage();

    fireEvent.click(await findButton(label));

    expect(await screen.findByText(message)).toBeInTheDocument();
    await expectPressable(label);
  });

  it('응답이 오기 전에 연달아 눌러도 한 번만 부른다', async () => {
    changeFollow.mockReturnValue(new Promise(() => {}));
    renderOrganizationPage();
    const button = await findButton('팔로우');

    act(() => {
      button.click();
      button.click();
    });
    await waitFor(() => expect(button).toHaveAttribute('aria-disabled', 'true'));
    await clickAndSettle(button);

    expect(changeFollow).toHaveBeenCalledTimes(1);
  });

  it('조직을 다시 읽을 때까지 포커스를 잃지 않은 채 눌리지 않고, 화면을 떠났다 돌아와도 그렇다', async () => {
    let respondToReread = (_response: Response) => {};
    readOrganization.mockReset().mockResolvedValueOnce(NOT_FOLLOWED);
    readOrganization.mockReturnValue(new Promise((resolve) => (respondToReread = resolve)));
    const { leavePage, returnToPage } = renderOrganizationPage();
    const button = await findButton('팔로우');
    button.focus();
    fireEvent.click(button);
    expect(await screen.findByText(FOLLOWED_TOAST)).toBeInTheDocument();
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).toHaveFocus();

    leavePage();
    returnToPage();
    const returnedButton = await findButton('팔로우');
    expect(returnedButton).toHaveAttribute('aria-disabled', 'true');
    await clickAndSettle(returnedButton);
    expect(changeFollow).toHaveBeenCalledTimes(1);

    await act(async () => respondToReread(FOLLOWED));
    await expectPressable('팔로잉');
  });

  it('조직을 다시 읽지 못하면 옛 버튼으로 돌아가고, 다시 눌러도 방금 한 팔로우를 되돌리지 않는다', async () => {
    readOrganization.mockReset().mockResolvedValueOnce(NOT_FOLLOWED).mockResolvedValue(respondWithFailure());
    renderOrganizationPage();
    fireEvent.click(await findButton('팔로우'));
    expect(await screen.findByText(FOLLOWED_TOAST)).toBeInTheDocument();
    await expectPressable('팔로우');

    fireEvent.click(await findButton('팔로우'));

    await waitFor(() => expect(changeFollow.mock.calls).toEqual([['POST'], ['POST']]));
  });
});
