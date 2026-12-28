import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { createOrganization } from '@/entities/organization/testing/create-organization';
import { OrganizationDetailView } from '@/views/organization-detail/ui/organization-detail-view';

const ORGANIZATION_ID = '01a2bde1-eca1-7b2e-90d1-22150c7d3917';

const originalFetch = global.fetch;

const respondWithFailure = async () =>
  ({
    ok: false,
    status: 500,
    json: async () => ({ status: 998, data: null, message: '실패' }),
  }) as unknown as Response;

const respondWithOrganization = async () =>
  ({
    ok: true,
    status: 200,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ status: 200, data: createOrganization({ name: '운영 DB 길드' }), message: 'OK' }),
  }) as unknown as Response;

const renderView = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <OrganizationDetailView organizationId={ORGANIZATION_ID} />
    </QueryClientProvider>,
  );

describe('조직 화면', () => {
  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('조직을 불러오는 동안 불러오는 중이라고 알리는 뼈대를 보인다', () => {
    global.fetch = () => new Promise<Response>(() => {});

    renderView();

    expect(screen.getByRole('status', { name: '조직을 불러오는 중' })).toBeInTheDocument();
  });

  it('조직을 불러오지 못하면 실패했다고 알리고 다시 시도할 수 있게 한다', async () => {
    global.fetch = respondWithFailure;

    renderView();

    expect(await screen.findByText('조직을 불러오지 못했어요.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '다시 시도' })).toBeInTheDocument();
  });

  it('불러오지 못한 화면에서 다시 시도를 누르면 다시 읽어 조직 이름을 보인다', async () => {
    const user = userEvent.setup();
    global.fetch = respondWithFailure;
    renderView();
    const retryButton = await screen.findByRole('button', { name: '다시 시도' });

    global.fetch = respondWithOrganization;
    await user.click(retryButton);

    expect(await screen.findByRole('heading', { level: 1, name: '운영 DB 길드' })).toBeInTheDocument();
    expect(screen.queryByText('조직을 불러오지 못했어요.')).not.toBeInTheDocument();
  });
});
