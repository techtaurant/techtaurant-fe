import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { createOrganization } from '@/entities/organization/testing/create-organization';
import { createOrganizationMember } from '@/entities/organization/testing/create-organization-member';
import { getMeQueryKey } from '@/entities/user';
import { mockJoinRequest, reply } from '@/features/organization-join-request/testing/mock-join-request';
import { ApiError } from '@/shared/api/api-error';
import { stubViewportWidth } from '@/shared/lib/stub-viewport-width';
import { listReply } from '@/views/organization-detail/testing/mock-organization-membership';
import { OrganizationDetailView } from '@/views/organization-detail/ui/organization-detail-view';
import { OrganizationTabs } from '@/views/organization-detail/ui/organization-tabs';

const ORGANIZATION_ID = '01a2bde1-eca1-7b2e-90d1-22150c7d3917';
const ORGANIZATION_PATH = `/orgs/${ORGANIZATION_ID}`;

const mockPush = jest.fn();
let mockSearch = '';
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
  useSearchParams: () => new URLSearchParams(mockSearch),
}));

const originalFetch = global.fetch;

const createTabs = () => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <OrganizationTabs organizationId={ORGANIZATION_ID} />
  </QueryClientProvider>
);

const getSelectedTabNames = () => screen.queryAllByRole('tab', { selected: true }).map((tab) => tab.textContent);

describe('조직 화면의 탭', () => {
  beforeEach(() => {
    mockPush.mockReset();
    global.fetch = () => new Promise<Response>(() => {});
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it.each([
    { search: '', tabName: '글' },
    { search: 'tab=series', tabName: '시리즈' },
    { search: 'tab=members', tabName: '멤버' },
    { search: 'tab=unknown', tabName: '글' },
  ])('주소의 값이 "$search"이면 "$tabName" 탭이 골라져 있다', ({ search, tabName }) => {
    mockSearch = search;
    render(createTabs());

    expect(getSelectedTabNames()).toEqual([tabName]);
  });

  it('탭을 누르면 스크롤은 그대로 두고 그 탭의 주소로 가며, 고른 카테고리는 주소에서 지운다', async () => {
    const user = userEvent.setup();
    mockSearch = 'tab=posts&category=java';
    const { rerender } = render(createTabs());
    expect(getSelectedTabNames()).toEqual(['글']);

    await user.click(screen.getByRole('tab', { name: '시리즈' }));
    expect(mockPush).toHaveBeenLastCalledWith(`${ORGANIZATION_PATH}?tab=series`, { scroll: false });

    mockSearch = 'tab=series';
    rerender(createTabs());
    await user.click(screen.getByRole('tab', { name: '글' }));
    expect(mockPush).toHaveBeenLastCalledWith(ORGANIZATION_PATH, { scroll: false });
  });
});

describe('가입 요청 탭', () => {
  const admin = createOrganization({ viewerRole: 'ADMIN', isAcceptingJoinRequests: false });
  const publicTabs = ['글', '시리즈', '멤버'];
  const tabs = () => screen.queryAllByRole('tab').map((tab) => tab.textContent);
  const requestsTab = () => screen.queryByRole('tab', { name: '가입 요청' });
  const empty = '초대로만 가입하는 조직이에요';

  function setup(organization = admin) {
    stubViewportWidth(390);
    mockSearch = 'tab=requests';
    const { client, read } = mockJoinRequest(organization);
    const pending = jest.fn(async (): Promise<Response> => listReply([]));
    const invites = jest.fn(async () => listReply([]));
    const identity = Promise.withResolvers<Response>();
    global.fetch = async (url, init) => {
      const path = new URL(String(url)).pathname;
      if (init?.method === 'GET' && path === `/api/organizations/${organization.id}/join-requests`) return pending();
      if (path === `/open-api/organizations/${organization.id}`) return read();
      if (path === '/api/users/me') return identity.promise;
      if (path.endsWith('/invites') || path.endsWith('/invite-candidates')) return invites();
      if (path.endsWith('/members'))
        return listReply(['a', 'b', 'c'].map((id) => createOrganizationMember(id, 'MEMBER')));
      if (path.endsWith('/organization-invites')) return listReply([]);
      return new Promise<Response>(() => {});
    };
    const open = () =>
      render(
        <QueryClientProvider client={client}>
          <OrganizationDetailView organizationId={organization.id} />
        </QueryClientProvider>,
      );
    return { client, read, pending, identity, open, invites };
  }

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it.each(['ADMIN', 'MEMBER', null] as const)(
    '멤버 탭에서 관리자만 멤버 수와 초대 도구를 보고 초대를 조회한다 (%s)',
    async (viewerRole) => {
      const { invites, open } = setup(createOrganization({ viewerRole }));
      mockSearch = 'tab=members';
      open();
      await screen.findByRole('list', { name: '조직 멤버' });
      const field = screen.queryByRole('combobox', { name: '멤버 초대' });
      const count = screen.queryByText('멤버 3명');
      if (viewerRole === 'ADMIN') {
        expect(field).toBeVisible();
        expect(count).toBeVisible();
        expect(invites).toHaveBeenCalledTimes(1);
      } else {
        expect(field).toBeNull();
        expect(count).toBeNull();
        expect(invites).not.toHaveBeenCalled();
      }
    },
  );

  it('관리자는 맨 뒤 네 번째 탭이 열리고 조직의 가입 정책에 맞는 목록이 보인다', async () => {
    const { pending, open } = setup();
    open();

    expect(await screen.findByText(empty)).toBeVisible();
    expect(tabs()).toEqual([...publicTabs, '가입 요청']);
    expect(getSelectedTabNames()).toEqual(['가입 요청']);
    expect(pending).toHaveBeenCalledTimes(1);
  });

  it.each(['MEMBER', null] as const)('역할이 %s이면 글 탭이 열리고 관리자 조회를 하지 않는다', async (viewerRole) => {
    const { pending, open } = setup(createOrganization({ viewerRole }));
    open();
    await screen.findByRole('tab', { name: '글', selected: true });

    expect(tabs()).toEqual(publicTabs);
    expect(getSelectedTabNames()).toEqual(['글']);
    expect(pending).not.toHaveBeenCalled();
  });

  it('다른 탭에서 가입 요청을 누를 때까지 요청 목록은 읽지 않는다', async () => {
    const { pending, open } = setup();
    mockSearch = 'tab=members';
    mockPush.mockClear();
    open();
    const tab = await screen.findByRole('tab', { name: '가입 요청' });
    expect(pending).not.toHaveBeenCalled();

    await userEvent.setup().click(tab);

    expect(mockPush).toHaveBeenCalledWith(`${ORGANIZATION_PATH}?tab=requests`, { scroll: false });
  });

  it('목록 조회 중 관리자 권한을 잃으면 가입 요청 탭을 없애고 글을 연다', async () => {
    const { read, pending, open } = setup();
    pending.mockResolvedValue(reply(403, 9003));
    read.mockResolvedValue(reply(200, 200, createOrganization({ viewerRole: 'MEMBER' })));
    open();

    await waitFor(() => expect(pending).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByTestId('organization-viewer-role')).toHaveTextContent('내 역할 멤버'));
    expect(tabs()).toEqual(publicTabs);
    expect(getSelectedTabNames()).toEqual(['글']);
  });

  it('가입 요청 주소로 열면 확인 중에 글 탭을 선택하거나 글과 카테고리 목록을 요청하지 않는다', async () => {
    const { client, identity, pending, open } = setup();
    client.removeQueries({ queryKey: getMeQueryKey() });
    const requests = jest.spyOn(global, 'fetch');
    open();
    const selected = getSelectedTabNames();
    expect(pending).not.toHaveBeenCalled();
    identity.resolve(Object.assign(reply(200), { json: async () => ({ data: { id: 'me' } }) }));
    await screen.findByText(empty);
    const paths = requests.mock.calls.map(([url]) => new URL(String(url)).pathname);
    const content = paths.filter((path) => path.endsWith('/posts') || path.endsWith('/categories'));
    expect({ selected, content }).toEqual({ selected: [], content: [] });
    expect(getSelectedTabNames()).toEqual(['가입 요청']);
    expect(pending).toHaveBeenCalledTimes(1);
  });

  it('조직에 ADMIN이 남아 있어도 로그인 확인이 끝나기 전에는 관리자 탭과 조회를 열지 않는다', async () => {
    const { client, pending, identity, open } = setup();
    client.removeQueries({ queryKey: getMeQueryKey() });
    open();
    expect(requestsTab()).toBeNull();
    expect(pending).not.toHaveBeenCalled();

    identity.resolve(Object.assign(reply(200), { json: async () => ({ data: { id: 'me' } }) }));

    expect(await screen.findByText(empty)).toBeVisible();
    expect(getSelectedTabNames()).toEqual(['가입 요청']);
  });

  it('/write에서 돌아올 때 내 정보 재조회 중이면 캐시의 관리자 역할로 목록을 열지 않는다', async () => {
    const { client, pending, read, open } = setup();
    const view = open();
    await screen.findByTestId('organization-viewer-role');
    view.unmount();
    pending.mockClear();
    const me = Promise.withResolvers<{ data: { id: string } }>();
    const account = client.fetchQuery({ queryKey: getMeQueryKey(), staleTime: 0, queryFn: () => me.promise });
    read.mockResolvedValue(reply(200, 200, createOrganization({ viewerRole: 'MEMBER' })));

    open();
    expect(requestsTab()).toBeNull();
    expect(pending).not.toHaveBeenCalled();
    expect(screen.queryByTestId('organization-viewer-role')).toBeNull();
    await act(async () => {
      me.resolve({ data: { id: 'other' } });
      await account;
    });

    await waitFor(() => expect(screen.getByTestId('organization-viewer-role')).toHaveTextContent('내 역할 멤버'));
    expect(getSelectedTabNames()).toEqual(['글']);
    expect(pending).not.toHaveBeenCalled();
  });

  it.each([
    ['계정 전환', false],
    ['로그아웃', false],
    ['401', false],
    ['계정 전환', true],
    ['로그아웃', true],
    ['401', true],
  ] as const)('%s 후 역할을 확인하기 전에는 관리자 탭과 조회를 막는다 (/write 복귀 %s)', async (event, returned) => {
    const { client, pending, read, open } = setup();
    const view = open();
    expect(await screen.findByTestId('organization-viewer-role')).toHaveTextContent('관리자');
    if (returned) view.unmount();
    else expect(await screen.findByText(empty)).toBeVisible();
    const response = Promise.withResolvers<Response>();
    read.mockClear().mockReturnValue(response.promise);
    pending.mockClear();
    const queryKey = getMeQueryKey();
    const switching = event === '계정 전환';

    await act(async () => {
      if (event === '401') {
        await client.prefetchQuery({
          queryKey,
          staleTime: 0,
          queryFn: () => Promise.reject(new ApiError({ httpStatus: 401 })),
        });
      } else {
        client.setQueryData(queryKey, { data: switching ? { id: 'other' } : null });
      }
    });
    if (returned) open();

    await waitFor(() => expect(read).toHaveBeenCalled());
    expect(requestsTab()).toBeNull();
    expect(screen.queryByTestId('organization-viewer-role')).toBeNull();
    expect(screen.queryByText(empty)).toBeNull();
    expect(pending).not.toHaveBeenCalled();

    await act(async () => response.resolve(reply(200, 200, switching ? admin : createOrganization())));
    if (switching) {
      expect(await screen.findByText(empty)).toBeVisible();
      expect(getSelectedTabNames()).toEqual(['가입 요청']);
      expect(pending).toHaveBeenCalledTimes(1);
    } else {
      await screen.findByRole('tab', { name: '글', selected: true });
      expect(requestsTab()).toBeNull();
      expect(pending).not.toHaveBeenCalled();
    }
  });
});
