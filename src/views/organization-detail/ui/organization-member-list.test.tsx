import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { createOrganization } from '@/entities/organization/testing/create-organization';
import { createOrganizationMember } from '@/entities/organization/testing/create-organization-member';
import { getMeQueryKey } from '@/entities/user';
import { mockJoinRequest, reply } from '@/features/organization-join-request/testing/mock-join-request';
import { stubViewportWidth } from '@/shared/lib/stub-viewport-width';
import { listReply } from '@/views/organization-detail/testing/mock-organization-membership';
import { OrganizationDetailView } from '@/views/organization-detail/ui/organization-detail-view';
import { OrganizationMemberList } from '@/views/organization-detail/ui/organization-member-list';

const originalFetch = global.fetch;
const admin = createOrganizationMember('admin', 'ADMIN', { name: '하나', handle: 'hana.dev' });
const members = [createOrganizationMember('zoo', 'MEMBER'), admin, createOrganizationMember('ace', 'MEMBER')];

function renderMembers(viewerId: string | null, response = Promise.resolve(listReply(members))) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  client.setQueryData(getMeQueryKey(), { data: viewerId ? { id: viewerId } : null });
  global.fetch = async (url, init) => {
    if (init?.method === 'GET' && new URL(String(url)).pathname === '/open-api/organizations/org-1/members') {
      return response;
    }
    throw new Error(`뜻밖의 요청: ${init?.method} ${url}`);
  };

  render(
    <QueryClientProvider client={client}>
      <OrganizationMemberList organizationId="org-1" />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  global.fetch = originalFetch;
});

describe('조직 멤버 목록', () => {
  it('관리자가 먼저 나오고 같은 역할의 멤버는 가입한 순서 그대로다', async () => {
    renderMembers(null);

    const list = await screen.findByRole('list', { name: '조직 멤버' });
    const rows = within(list).getAllByRole('listitem');
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent('하나');
    expect(rows[1]).toHaveTextContent('zoo');
    expect(rows[2]).toHaveTextContent('ace');
  });

  it('로그인하면 내 줄에만 나 배지가 있다', async () => {
    renderMembers('ace');

    const list = await screen.findByRole('list', { name: '조직 멤버' });
    const myLink = within(list).getByRole('link', { name: /ace/ });
    expect(within(list).getByText('나')).toBe(within(myLink).getByText('나'));
  });

  it('로그인하지 않아도 목록을 보고 어느 줄에도 나 배지가 없다', async () => {
    renderMembers(null);

    const list = await screen.findByRole('list', { name: '조직 멤버' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(3);
    expect(within(list).queryByText('나')).not.toBeInTheDocument();
  });

  it('관리자 줄의 이름, 역할과 아이디가 하나의 프로필 링크 안에 있다', async () => {
    renderMembers(null, Promise.resolve(listReply([admin])));

    const row = await screen.findByRole('listitem');
    const link = within(row).getByRole('link');
    expect(link).toHaveAttribute('href', '/users/admin');
    expect(link).toHaveTextContent('하나');
    expect(link).toHaveTextContent('역할 관리자');
    expect(link).toHaveTextContent('@hana.dev');
  });

  it('조회 중에는 멤버를 불러오는 중이라고 알린다', () => {
    renderMembers(null, new Promise<Response>(() => {}));

    expect(screen.getByRole('status', { name: '멤버를 불러오는 중' })).toBeVisible();
  });

  it('조회에 실패하면 이유와 다시 시도 버튼이 보인다', async () => {
    renderMembers(null, Promise.resolve(reply(500)));

    expect(await screen.findByText('멤버를 불러오지 못했어요.')).toBeVisible();
    expect(screen.getByRole('button', { name: '다시 시도' })).toBeEnabled();
  });
});

jest.mock('next/navigation', () => ({
  useRouter: () => ({}),
  useSearchParams: () => new URLSearchParams('tab=members'),
}));

function detail(viewerRole: 'ADMIN' | 'MEMBER' | null, others = members) {
  stubViewportWidth(390);
  const org = createOrganization({ viewerRole });
  const { client } = mockJoinRequest(org);
  client.setQueryData(getMeQueryKey(), { data: { id: viewerRole === 'ADMIN' ? 'admin' : 'ace' } });
  global.fetch = async (url) => listReply(String(url).endsWith('/members') ? others : []);
  render(
    <QueryClientProvider client={client}>
      <OrganizationDetailView organizationId={org.id} />
    </QueryClientProvider>,
  );
}

it.each(['ADMIN', 'MEMBER', null] as const)(
  '조직 역할 %s에서 관리자만 링크 밖에 관리 버튼이 있고 마지막 관리자는 자신을 관리하지 않는다',
  async (role) => {
    detail(role);
    const link = await screen.findByRole('link', { name: /zoo/ });
    const button = screen.queryByRole('button', { name: 'zoo 님 관리' });
    if (role === 'ADMIN') {
      expect(button).toBeVisible();
      expect(link).not.toContainElement(button);
      expect(screen.queryByRole('button', { name: '하나 님 관리' })).toBeNull();
    } else expect(screen.queryByRole('button', { name: /님 관리$/ })).toBeNull();
  },
);

it('관리자가 둘이면 내 역할과 다른 관리자의 역할을 모두 낮출 수 있다', async () => {
  detail('ADMIN', [admin, createOrganizationMember('둘', 'ADMIN')]);
  const user = userEvent.setup();
  for (const name of ['하나', '둘']) {
    await user.click(await screen.findByRole('button', { name: name + ' 님 관리' }));
    await screen.findByRole('menuitem', { name: '멤버로 바꾸기' });
    if (name === '하나') expect(screen.getAllByRole('menuitem')).toHaveLength(1);
    else expect(screen.getByRole('menuitem', { name: '내보내기' })).toBeVisible();
    await user.keyboard('{Escape}');
  }
});

it('일반 멤버의 메뉴에는 승격과 내보내기가 있다', async () => {
  detail('ADMIN');
  await userEvent.click(await screen.findByRole('button', { name: 'zoo 님 관리' }));
  expect(await screen.findByRole('menuitem', { name: '관리자로 바꾸기' })).toBeVisible();
  expect(screen.getByRole('menuitem', { name: '내보내기' })).toBeVisible();
});
