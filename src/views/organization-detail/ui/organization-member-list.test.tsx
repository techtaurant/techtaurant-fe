import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';

import { createOrganizationMember } from '@/entities/organization/testing/create-organization-member';
import { getMeQueryKey } from '@/entities/user';
import { reply } from '@/features/organization-join-request/testing/mock-join-request';
import { listReply } from '@/views/organization-detail/testing/mock-organization-membership';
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

describe('조직 멤버 목록', () => {
  afterEach(() => {
    global.fetch = originalFetch;
  });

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
