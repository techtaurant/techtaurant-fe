import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';

import type { UserOrganizationResponse } from '@/shared/api/generated';
import { UserOrganizationList } from '@/views/user-detail/ui/user-organization-list';

const ORGANIZATIONS: UserOrganizationResponse[] = [
  { id: 'db-guild-id', name: '운영 DB 길드', role: 'ADMIN' },
  { id: 'techtaurant-id', name: '테크식당', role: 'MEMBER' },
];

const fetchMock = jest.fn<Promise<Response>, Parameters<typeof fetch>>();

const respondWith = (status: number, organizations: UserOrganizationResponse[] | null) =>
  fetchMock.mockResolvedValue({
    ok: status === 200,
    status,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ status, data: organizations, message: '' }),
  } as unknown as Response);

const renderOrganizationList = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <UserOrganizationList userId="author-id" />
    </QueryClientProvider>,
  );

describe('프로필의 소속 조직', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    fetchMock.mockReset();
    global.fetch = fetchMock;
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('소속 조직마다 그 조직 화면으로 가는 링크를 보인다', async () => {
    respondWith(200, ORGANIZATIONS);

    renderOrganizationList();

    const organizationList = await screen.findByRole('list', { name: '소속 조직' });
    expect(screen.getByText('소속')).toBeInTheDocument();
    expect(within(organizationList).getAllByRole('link')).toHaveLength(2);
    expect(within(organizationList).getByRole('link', { name: '운영 DB 길드' })).toHaveAttribute(
      'href',
      '/orgs/db-guild-id',
    );
    expect(within(organizationList).getByRole('link', { name: '테크식당' })).toHaveAttribute(
      'href',
      '/orgs/techtaurant-id',
    );
  });

  it.each([
    ['소속 조직이 없으면', 200, []],
    ['소속 조직을 읽지 못하면', 500, null],
  ])('%s "소속" 줄이 없다', async (_, status, organizations) => {
    respondWith(status, organizations);

    const { container } = renderOrganizationList();

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    await act(async () => new Promise<void>((resolve) => setTimeout(resolve)));
    expect(container).toBeEmptyDOMElement();
  });
});
