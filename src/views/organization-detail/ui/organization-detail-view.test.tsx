import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { createOrganization } from '@/entities/organization/testing/create-organization';
import { getMeQueryKey } from '@/entities/user';
import { mockJoinRequest, reply } from '@/features/organization-join-request/testing/mock-join-request';
import { ApiError } from '@/shared/api/api-error';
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

const renderView = (client = new QueryClient({ defaultOptions: { queries: { retry: false } } })) =>
  render(
    <QueryClientProvider client={client}>
      <OrganizationDetailView organizationId={ORGANIZATION_ID} />
    </QueryClientProvider>,
  );

describe('조직 화면', () => {
  afterEach(() => {
    global.fetch = originalFetch;
  });

  it.each([
    ['계정 전환', '관리자'],
    ['계정 전환', '가입 요청 대기'],
    ['401', '관리자'],
    ['401', '가입 요청 대기'],
  ])('%s 시 이전 계정의 %s 상태를 지우고 조직을 다시 읽는다', async (change, state) => {
    const admin = state === '관리자';
    const { client, read } = mockJoinRequest(
      createOrganization(admin ? { viewerRole: 'ADMIN' } : { viewerJoinRequestStatus: 'PENDING' }),
    );
    const response = Promise.withResolvers<Response>();
    read.mockReturnValue(response.promise);
    const api = global.fetch;
    const res = Object.assign(reply(200), { json: async () => ({ status: 200, data: [], message: '' }) });
    global.fetch = async (url, req) =>
      !admin && req?.method === 'GET' && `${url}`.endsWith('/api/users/me/organization-invites') ? res : api(url, req);
    renderView(client);
    const cancel = () => screen.queryByRole('button', { name: '가입 요청 취소' });
    const notice = () => screen.queryByText(/가입을 요청했어요/);
    const role = () => screen.queryByTestId('organization-viewer-role');
    if (admin) {
      expect(role()).toHaveTextContent('관리자');
    } else {
      await screen.findByRole('button', { name: '가입 요청 취소' });
      expect(cancel()).toBeVisible();
      expect(notice()).toBeVisible();
    }

    await act(async () => {
      if (change === '401') {
        await client.prefetchQuery({
          queryKey: getMeQueryKey(),
          staleTime: 0,
          queryFn: () => Promise.reject(new ApiError({ httpStatus: 401 })),
        });
      } else {
        client.setQueryData(getMeQueryKey(), { data: { id: 'other' } });
      }
    });

    await waitFor(() => expect(read).toHaveBeenCalled());
    expect(role()).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: '조직 수정' })).not.toBeInTheDocument();
    expect(cancel()).not.toBeInTheDocument();
    expect(notice()).not.toBeInTheDocument();

    await act(async () => response.resolve(reply(200, 200, createOrganization())));
    expect(await screen.findByRole('button', { name: '팔로우' })).toBeVisible();
    expect(role()).not.toBeInTheDocument();
    expect(cancel()).not.toBeInTheDocument();
    expect(notice()).not.toBeInTheDocument();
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
