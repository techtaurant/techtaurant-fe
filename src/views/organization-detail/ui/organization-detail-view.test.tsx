import { focusManager, onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { createOrganization } from '@/entities/organization/testing/create-organization';
import { getMeQueryKey } from '@/entities/user';
import { mockJoinRequest, reply } from '@/features/organization-join-request/testing/mock-join-request';
import { ApiError } from '@/shared/api/api-error';
import { OrganizationDetailView } from '@/views/organization-detail/ui/organization-detail-view';

const ORGANIZATION_ID = '01a2bde1-eca1-7b2e-90d1-22150c7d3917';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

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
    focusManager.setFocused(undefined);
    onlineManager.setOnline(true);
  });

  const message = '함께 공부하고 싶어요';
  const join = () => screen.findByRole('button', { name: '가입 요청' });
  const empty = Object.assign(reply(200), { json: async () => ({ status: 200, data: [], message: '' }) });
  const denied = Object.assign(reply(401), { clone: () => reply(401) });
  // 재조회와 React Query가 다음 틱에 보내는 화면 갱신 알림을 차례로 기다린다.
  async function flush(action?: () => void) {
    await act(async () => action?.());
    await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
  }

  function mockPage(guest = false) {
    const { client, read } = mockJoinRequest(createOrganization());
    if (guest) client.removeQueries({ queryKey: getMeQueryKey() });
    const api = global.fetch;
    const invites = jest.fn(async (): Promise<Response> => empty);
    // 시나리오에서 준비한 응답을 다 쓰면 무한 재조회를 막기 위해 다음 응답은 보류한다.
    const me = jest.fn(() => new Promise<Response>(() => {})).mockResolvedValueOnce(denied);
    global.fetch = async (url, init) => {
      if (String(url).endsWith('/api/users/me/organization-invites')) return invites();
      if (String(url).endsWith('/api/users/me')) return me();
      return api(url, init);
    };
    return { client, read, invites, me };
  }

  async function writeRequest() {
    const page = mockPage();
    renderView(page.client);
    const user = userEvent.setup();
    await user.click(await join());
    await user.type(await screen.findByRole('textbox'), message);
    expect(screen.getByRole('textbox')).toHaveValue(message);
    return { ...page, user };
  }

  function resume(event = '창 복귀') {
    const toggle = (on: boolean) => (event === '재연결' ? onlineManager.setOnline(on) : focusManager.setFocused(on));
    toggle(false);
    return flush(() => toggle(true));
  }

  it.each(['창 복귀', '재연결'])('%s 때 초대 재조회 중과 완료 후에 가입 요청 창과 쓴 말이 남는다', async (event) => {
    const { invites, client } = await writeRequest();
    const response = Promise.withResolvers<Response>();
    invites.mockClear().mockReturnValueOnce(response.promise);
    const draft = () => screen.queryByRole('dialog') && screen.queryByRole<HTMLTextAreaElement>('textbox')?.value;
    await resume(event);
    expect(invites).toHaveBeenCalledTimes(1);
    const during = draft();
    await flush(() => response.resolve(empty));
    expect(client.isFetching()).toBe(0);
    expect([during, draft()]).toEqual([message, message]);
  });

  it('내 정보 재조회가 500으로 실패해도 가입 요청 초안과 받은 초대 조회를 유지한다', async () => {
    const { client, me, invites } = await writeRequest();
    client.setQueryData(['organization-viewer-id'], 'me');
    me.mockReset().mockResolvedValue(reply(500));
    await flush(() => client.refetchQueries({ queryKey: getMeQueryKey() }));
    expect(client.getQueryState(getMeQueryKey())?.error).toMatchObject({ httpStatus: 500 });
    expect(screen.getByRole('textbox')).toHaveValue(message);
    invites.mockClear();
    await resume();
    expect(invites).toHaveBeenCalled();
  });

  it('게스트의 첫 401 뒤 가입 요청 버튼이 나타나고 내 정보 조회가 반복되지 않는다', async () => {
    const { client, me, invites } = mockPage(true);
    me.mockResolvedValueOnce(denied);
    renderView(client);
    for (let i = 0; i < 3; i++) await flush();
    expect(me).toHaveBeenCalled();
    expect(me.mock.calls.length).toBeLessThanOrEqual(2);
    expect(screen.getByRole('button', { name: '가입 요청' })).toBeVisible();
    expect(invites).not.toHaveBeenCalled();
  });

  it('게스트가 창에 복귀하면 가입 요청 버튼의 포커스를 유지하고 401 뒤에 내 정보를 반복 조회하지 않는다', async () => {
    const { client, me, invites } = mockPage(true);
    // 첫 마운트에서만 반복을 막아 포커스를 줄 수 있게 한다.
    client.setQueryDefaults(getMeQueryKey(), { retryOnMount: false });
    renderView(client);
    const button = await join();
    client.setQueryDefaults(getMeQueryKey(), { retryOnMount: true });
    const response = Promise.withResolvers<Response>();
    me.mockReturnValueOnce(response.promise);
    button.focus();
    expect(button).toHaveFocus();
    await resume();
    expect(me).toHaveBeenCalledTimes(2);
    const focused = button === document.activeElement;
    const loading = !!screen.queryByRole('status', { name: '조직 초대를 불러오는 중' });
    await flush(() => response.resolve(denied));
    expect(invites).not.toHaveBeenCalled();
    const requests = me.mock.calls.length;
    expect({ focused, loading, requests }).toEqual({ focused: true, loading: false, requests: 2 });
    expect(button).toHaveFocus();
  });

  it.each([
    ['계정 전환', '응답 보류'],
    ['401', '응답 보류'],
    ['계정 전환', '즉시 응답'],
    ['401', '즉시 응답'],
  ])('%s 뒤 가입 요청 창에 이전 사람이 쓴 말이 남지 않는다 (%s)', async (event, timing) => {
    const { client, read, user, me } = await writeRequest();
    const response = timing === '응답 보류' ? Promise.withResolvers<Response>() : null;
    if (response) read.mockReturnValueOnce(response.promise);
    const immediateLogout = event === '401' && !response;
    if (immediateLogout) me.mockResolvedValueOnce(denied);
    const switchUser = () => client.setQueryData(getMeQueryKey(), { data: { id: 'other' } });
    await flush(event === '401' ? () => client.refetchQueries({ queryKey: getMeQueryKey() }) : switchUser);
    if (immediateLogout) {
      // 조직을 다시 읽은 뒤 버튼이 내 정보를 재구독하기 전에도 진행 중인 조회가 잠시 0건이다.
      await waitFor(() => expect(read).toHaveBeenCalled());
      await join();
      await flush();
      expect(me.mock.calls.length).toBeLessThanOrEqual(2);
    }
    if (response) await screen.findByRole('status', { name: '조직을 불러오는 중' });
    else await waitFor(() => expect(client.isFetching()).toBe(0));
    expect(read).toHaveBeenCalled();
    expect(screen.queryByDisplayValue(message)).toBeNull();
    if (response) await flush(() => response.resolve(reply(200, 200, createOrganization())));
    if (event === '401') await flush(switchUser);
    await user.click(await join());
    expect(await screen.findByRole('textbox')).toHaveValue('');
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
