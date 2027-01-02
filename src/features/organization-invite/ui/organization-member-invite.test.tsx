import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import {
  getInviteCandidatesQueryKey,
  getOrganizationInvitesQueryKey,
  getOrganizationQueryKey,
  useGetOrganization,
  useGetOrganizationMembers,
} from '@/entities/organization';
import { createOrganization } from '@/entities/organization/testing/create-organization';
import { getMeQueryKey } from '@/entities/user';
import { OrganizationMemberInvite } from '@/features/organization-invite/ui/organization-member-invite';
import { ApiError } from '@/shared/api/api-error';
import type { OrganizationInviteCandidateResponse } from '@/shared/api/generated';
import { refreshCachedBlockFilteredLists, refreshCachedSearchUserLists } from '@/shared/api/refresh-cached-lists';
import { stubViewportWidth } from '@/shared/lib/stub-viewport-width';
import { toast, Toaster } from '@/shared/ui/toast';

const admin = createOrganization({ viewerRole: 'ADMIN' });
const candidate = (name: string, state: OrganizationInviteCandidateResponse['state'] = 'INVITABLE') => ({
  user: { id: name, name, handle: 'user-' + name, isAgent: false },
  state,
});
const first = candidate('하나');
const reply = (data: unknown, status = 200, code = status) =>
  ({
    ok: status < 400,
    status,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ status: code, data, message: '' }),
  }) as Response;
const originalFetch = global.fetch;
const input = () => screen.getByRole('combobox', { name: '멤버 초대' });
const loading = '사람을 찾는 중이에요.';
const empty = '이름이나 아이디가 맞는 사람이 없어요.';

function Invite() {
  const { data } = useGetOrganization(admin.id);
  useGetOrganizationMembers(admin.id, true);
  return data && <OrganizationMemberInvite organization={data} />;
}

const invite = { inviteId: 'i', invitee: first.user, invitedAt: '2020-12-24T05:20:00Z' };
const send = () => screen.getByRole('button', { name: '초대 보내기' });
const pending = () => screen.queryByRole('list', { name: '보낸 초대' });

function setup(initial = reply([])) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  client.setQueryData(getMeQueryKey(), { data: { id: 'me' } });
  client.setQueryData(getOrganizationQueryKey(admin.id), { data: admin });
  const search = jest.fn<Promise<Response>, [string | null]>().mockResolvedValue(reply([first]));
  const read = jest.fn(async () => reply(createOrganization({ viewerRole: 'MEMBER' })));
  const sent = jest.fn(async () => initial);
  const members = jest.fn(async () => reply([]));
  const cancel = jest.fn<Promise<Response>, [string]>().mockResolvedValue(reply(null, 204));
  const me = jest.fn(async () => reply({ id: 'me' }));
  const post = jest.fn<Promise<Response>, [unknown]>();
  global.fetch = async (url, init) => {
    const { pathname, searchParams } = new URL(String(url));
    if (init?.method === 'GET' && pathname === '/api/users/me') return me();
    if (init?.method === 'DELETE') return cancel(pathname);
    if (pathname === '/api/organizations/' + admin.id + '/invites') {
      if (init?.method === 'GET') return sent();
      if (init?.method === 'POST') return post(JSON.parse(String(init.body)));
    }
    if (pathname === '/open-api/organizations/' + admin.id + '/members') return members();
    if (init?.method === 'GET' && pathname === '/api/organizations/' + admin.id + '/invite-candidates') {
      return search(searchParams.get('keyword'));
    }
    if (init?.method === 'GET' && pathname === '/open-api/organizations/' + admin.id) return read();
    throw new Error('뜻밖의 요청 ' + pathname);
  };
  const open = () =>
    render(
      <QueryClientProvider client={client}>
        <Invite />
        <Toaster />
      </QueryClientProvider>,
    );
  return { client, search, sent, members, post, read, cancel, me, open, view: open() };
}

beforeEach(() => stubViewportWidth(390));
afterEach(() => {
  toast.dismiss();
  global.fetch = originalFetch;
  jest.useRealTimers();
});

it('빈 칸과 공백은 조회하지 않고 입력을 멈춘 지 300ms 뒤 한 번만 찾는다', async () => {
  jest.useFakeTimers();
  const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
  const advance = (ms: number) =>
    act(async () => {
      await jest.advanceTimersByTimeAsync(ms);
    });
  const { search } = setup();
  expect(input()).toHaveAttribute('placeholder', '초대할 사람 찾기');
  expect(input()).toHaveAccessibleDescription(
    '이름이나 아이디로 찾아 고른 뒤 초대를 보내요. 이미 멤버이거나 초대·가입 요청이 있는 사람은 목록에 없어요.',
  );
  await user.click(input());
  await advance(350);
  await user.keyboard('  ');
  await advance(350);
  expect(search).not.toHaveBeenCalled();
  await user.keyboard('so');
  await advance(250);
  await user.keyboard('lo');
  await advance(299);
  expect(search).not.toHaveBeenCalled();
  await advance(1);
  expect(search.mock.calls).toEqual([['solo']]);
});

it('서버가 찾은 초대 가능한 사람만 보이고 방향키로 고른 이름은 다시 검색하지 않는다', async () => {
  const { search } = setup();
  search.mockResolvedValue(
    reply([
      candidate('멤버', 'ALREADY_MEMBER'),
      candidate('초대', 'ALREADY_INVITED'),
      candidate('요청', 'ALREADY_REQUESTED'),
      first,
    ]),
  );
  const user = userEvent.setup();
  await user.type(input(), 'solo');
  expect(await screen.findByRole('option', { name: '하나 @user-하나' })).toBeVisible();
  expect(screen.getAllByRole('option')).toHaveLength(1);
  await user.keyboard('{ArrowDown}{Enter}');
  expect(input()).toHaveValue('하나');
  await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
  await act(() => new Promise<void>((resolve) => setTimeout(resolve, 350)));
  expect(search.mock.calls).toEqual([['solo']]);
});

it('한 글자부터 찾고 늦게 온 첫 응답이 새 결과를 덮지 않는다', async () => {
  const { search } = setup();
  const old = Promise.withResolvers<Response>();
  search.mockReturnValueOnce(old.promise).mockResolvedValue(reply([candidate('두리')]));
  const user = userEvent.setup();
  await user.type(input(), 's');
  await waitFor(() => expect(search).toHaveBeenCalledWith('s'));
  expect(screen.getByText(loading)).toBeVisible();
  await user.keyboard('o');
  expect(await screen.findByRole('option', { name: /두리/ })).toBeVisible();
  await act(async () => {
    old.resolve(reply([first]));
    await old.promise;
  });
  expect(screen.getByRole('option')).toHaveTextContent('두리');
  expect(search.mock.calls).toEqual([['s'], ['so']]);
});

it('가능한 후보가 없으면 빈 결과를 안내하고 새 입력 즉시 앞 결과를 숨긴다', async () => {
  const { search } = setup();
  const user = userEvent.setup();
  await user.type(input(), 's');
  await screen.findByRole('option');
  search.mockResolvedValue(reply([candidate('멤버', 'ALREADY_MEMBER')]));
  await user.keyboard('o');
  expect(screen.queryByRole('option')).toBeNull();
  expect(await screen.findByText(empty)).toBeVisible();
  expect(input()).toBeEnabled();
});

it('찾기 실패 후 다시 읽는 동안 같은 버튼과 초점을 유지하고 중복 호출을 막는다', async () => {
  const { search } = setup();
  const response = Promise.withResolvers<Response>();
  search.mockResolvedValueOnce(reply(null, 500)).mockReturnValueOnce(response.promise);
  const user = userEvent.setup();
  await user.type(input(), 's');
  expect(await screen.findByText('사람을 찾지 못했어요. 잠시 후 다시 시도해 주세요.')).toBeVisible();
  expect(screen.queryByText(empty)).toBeNull();
  const retry = screen.getByRole('button', { name: '다시 시도' });
  await user.click(retry);
  await waitFor(() => expect(retry).toHaveAttribute('aria-disabled', 'true'));
  expect(screen.getByRole('button', { name: '다시 시도' })).toBe(retry);
  expect(retry).toHaveFocus();
  await user.keyboard('{Enter}');
  expect(search).toHaveBeenCalledTimes(2);
  response.resolve(reply([first]));
  expect(await screen.findByRole('option')).toHaveTextContent('하나');
});

it('차단 전 진행 중인 조회를 새로 시작하고 이름 수정도 반영한다', async () => {
  const { search, client, read } = setup();
  read.mockResolvedValue(reply(admin));
  const old = Promise.withResolvers<Response>();
  search.mockReturnValueOnce(old.promise).mockResolvedValue(reply([candidate('두리')]));
  await userEvent.type(input(), 's');
  await waitFor(() => expect(search).toHaveBeenCalledTimes(1));
  await act(() => refreshCachedBlockFilteredLists(client));
  expect(await screen.findByRole('option')).toHaveTextContent('두리');
  old.resolve(reply([first]));
  search.mockResolvedValue(reply([candidate('새이름')]));
  await act(() => refreshCachedSearchUserLists(client));
  await waitFor(() => expect(screen.getByRole('option')).toHaveTextContent('새이름'));
});

it('화면을 떠난 사이 가입 정책이 바뀌고 후보가 삭제되면 같은 검색어로도 다시 읽는다', async () => {
  const { view, open, client, search } = setup();
  await userEvent.type(input(), 's');
  await screen.findByRole('option');
  view.unmount();
  client.setQueryData(getOrganizationQueryKey(admin.id), { data: { ...admin, isAcceptingJoinRequests: false } });
  search.mockResolvedValue(reply([]));
  open();
  await userEvent.type(input(), 's');
  expect(await screen.findByText(empty)).toBeVisible();
  expect(search).toHaveBeenCalledTimes(2);
});

it.each(['계정 전환', '로그아웃', '401'])('%s 뒤에는 앞 계정의 입력과 후보를 지우고 새로 읽는다', async (reason) => {
  const { client, search } = setup();
  await userEvent.type(input(), 's');
  await screen.findByRole('option');
  const queryKey = getMeQueryKey();
  if (reason === '401') {
    await client.prefetchQuery({
      queryKey,
      staleTime: 0,
      queryFn: () => Promise.reject(new ApiError({ httpStatus: 401 })),
    });
  } else client.setQueryData(queryKey, { data: reason === '로그아웃' ? null : { id: 'other' } });
  await waitFor(() => expect(screen.queryByRole('option')).toBeNull());
  if (reason !== '계정 전환') {
    expect(screen.queryByRole('combobox')).toBeNull();
    client.setQueryData(queryKey, { data: { id: 'me' } });
  }
  expect(await screen.findByRole('combobox')).toHaveValue('');
  expect(search).toHaveBeenCalledTimes(1);
  search.mockResolvedValue(reply([]));
  await userEvent.type(input(), 's');
  expect(await screen.findByText(empty)).toBeVisible();
  expect(search).toHaveBeenCalledTimes(2);
});

it('후보 조회가 403/9003이면 조직을 다시 읽어 관리자가 아닌 사람에게 칸을 숨긴다', async () => {
  const { read, search } = setup();
  search.mockResolvedValue(reply(null, 403, 9003));
  await userEvent.type(input(), 's');
  await waitFor(() => expect(read).toHaveBeenCalled());
  await waitFor(() => expect(screen.queryByRole('combobox')).toBeNull());
  expect(search).toHaveBeenCalledTimes(1);
});

async function selectPerson() {
  await userEvent.type(input(), 'solo');
  await userEvent.click(await screen.findByRole('option'));
  expect(send()).toBeEnabled();
}

it.each([
  ['INVITED', '하나 님에게 초대를 보냈어요'],
  ['ALREADY_INVITED', '이미 초대한 사람이에요'],
  ['ALREADY_MEMBER', '이미 멤버예요'],
])('%s 결과에 맞게 알리고 후보와 관련 목록을 다시 읽는다', async (result, message) => {
  const { client, post, sent, members } = setup();
  expect(send()).toBeDisabled();
  expect(send()).toHaveAccessibleDescription(
    '이름이나 아이디로 찾아 고른 뒤 초대를 보내요. 이미 멤버이거나 초대·가입 요청이 있는 사람은 목록에 없어요.',
  );
  await selectPerson();
  const other = [...getInviteCandidatesQueryKey(admin.id, { keyword: '하' }), 'me'];
  client.setQueryData(other, []);
  sent.mockResolvedValue(reply([invite]));
  members.mockClear();
  post.mockResolvedValue(reply([{ inviteeUserId: first.user.id, result }], 201));
  await userEvent.click(send());

  expect(await screen.findByText(message)).toBeVisible();
  expect(post.mock.calls).toEqual([[{ inviteeUserIds: [first.user.id], role: 'MEMBER' }]]);
  await waitFor(() => expect(input()).toHaveValue(''));
  expect(send()).toBeDisabled();
  expect(client.getQueryState(other)?.isInvalidated).toBe(true);
  if (result === 'ALREADY_MEMBER') expect(members).toHaveBeenCalled();
  else {
    await waitFor(() => expect(pending()).toHaveTextContent('하나'));
    expect(pending()).toHaveTextContent('@user-하나 · 12월 24일 14:20에 초대함');
    expect(pending()).toHaveTextContent('대기 중');
    expect(sent).toHaveBeenCalledTimes(2);
  }
});

it('전송 중 중복으로 보내지 않고 실패하면 고른 사람을 유지한다', async () => {
  const { post } = setup();
  const response = Promise.withResolvers<Response>();
  post.mockReturnValue(response.promise);
  await selectPerson();
  await userEvent.click(send());
  expect(send()).toBeDisabled();
  await userEvent.click(send());
  expect(post).toHaveBeenCalledTimes(1);
  response.resolve(reply(null, 500));
  expect(await screen.findByText('초대를 보내지 못했어요. 잠시 후 다시 시도해 주세요.')).toBeVisible();
  expect(input()).toHaveValue('하나');
  expect(send()).toBeEnabled();
});

it('보낸 초대만 다시 읽는 동안 초점과 버튼을 유지하고 중복 조회하지 않는다', async () => {
  const { sent } = setup(reply(null, 500));
  const response = Promise.withResolvers<Response>();
  sent.mockReturnValueOnce(response.promise);
  await screen.findByText('보낸 초대를 불러오지 못했어요.');
  expect(input()).toBeEnabled();
  const retry = screen.getByRole('button', { name: '다시 시도' });
  await userEvent.click(retry);
  await waitFor(() => expect(retry).toHaveAttribute('aria-disabled', 'true'));
  expect(retry).toHaveFocus();
  await userEvent.keyboard('{Enter}');
  expect(sent).toHaveBeenCalledTimes(2);
  response.resolve(reply([invite]));
  await waitFor(() => expect(pending()).toBeVisible());
});

it('차단과 프로필 수정 뒤 다시 읽고 화면 복귀 때 사라진 초대를 지운다', async () => {
  const { client, sent, view, open, read } = setup(reply([invite]));
  read.mockResolvedValue(reply(admin));
  await waitFor(() => expect(pending()).toHaveTextContent('하나'));
  sent.mockResolvedValue(reply([]));
  await act(() => refreshCachedBlockFilteredLists(client));
  await waitFor(() => expect(pending()).toBeNull());
  sent.mockResolvedValue(reply([{ ...invite, invitee: candidate('두리').user }]));
  await act(() => refreshCachedSearchUserLists(client));
  await waitFor(() => expect(pending()).toHaveTextContent('두리'));
  view.unmount();
  sent.mockResolvedValue(reply([]));
  open();
  await waitFor(() => expect(sent).toHaveBeenCalledTimes(4));
  expect(pending()).toBeNull();
});

it.each(['계정 전환', '로그아웃', '401'])('%s 뒤에는 보낸 초대를 앞 계정에서 가져오지 않는다', async (reason) => {
  const { client, sent } = setup(reply([invite]));
  await waitFor(() => expect(pending()).toHaveTextContent('하나'));
  const queryKey = getMeQueryKey();
  const response = Promise.withResolvers<Response>();
  sent.mockReturnValueOnce(response.promise);
  if (reason === '401')
    await client.prefetchQuery({
      queryKey,
      staleTime: 0,
      queryFn: () => Promise.reject(new ApiError({ httpStatus: 401 })),
    });
  else client.setQueryData(queryKey, { data: reason === '로그아웃' ? null : { id: 'other' } });
  await waitFor(() => expect(pending()).toBeNull());
  if (reason !== '계정 전환') expect(sent).toHaveBeenCalledTimes(1);
  else await waitFor(() => expect(sent).toHaveBeenCalledTimes(2));
  response.resolve(reply([]));
});

it.each(['조회', '전송'])('보낸 초대 %s 중 403/9003이면 조직을 다시 읽고 도구를 닫는다', async (action) => {
  const denied = reply(null, 403, 9003);
  const { read, post } = setup(action === '조회' ? denied : reply([]));
  if (action === '전송') {
    post.mockResolvedValue(denied);
    await selectPerson();
    await userEvent.click(send());
  }
  await waitFor(() => expect(read).toHaveBeenCalled());
  await waitFor(() => expect(screen.queryByRole('combobox')).toBeNull());
});

const cancelButton = (name = '하나') => screen.findByRole('button', { name: name + ' 님 초대 취소' });
const cancelled = '하나 님에게 보낸 초대를 취소했어요';
const handled = '이미 처리된 초대예요';
const failed = '초대를 취소하지 못했어요. 잠시 후 다시 시도해 주세요.';

it.each([
  [204, 204, cancelled],
  [404, 9006, handled],
] as const)('초대 취소 %i이면 보낸 목록과 후보를 다시 읽고 앞선 조회를 무시한다', async (status, code, message) => {
  const { client, sent, search, members, cancel } = setup(reply([invite]));
  search.mockResolvedValue(reply([]));
  await userEvent.type(input(), '하');
  await screen.findByText(empty);
  await userEvent.keyboard('{Escape}');
  const button = await cancelButton();
  expect(button).toHaveTextContent('취소');
  const old = Promise.withResolvers<Response>();
  sent.mockReturnValueOnce(old.promise).mockResolvedValue(reply([]));
  const before = client.refetchQueries({ queryKey: getOrganizationInvitesQueryKey(admin.id) });
  await waitFor(() => expect(sent).toHaveBeenCalledTimes(2));
  sent.mockClear();
  members.mockClear();
  search.mockClear().mockResolvedValue(reply([first]));
  cancel.mockResolvedValue(reply(null, status, code));
  await userEvent.click(button);
  expect(cancel.mock.calls).toEqual([['/api/organizations/' + admin.id + '/invites/i']]);
  expect(await screen.findByText(message)).toBeVisible();
  await waitFor(() => expect(pending()).toBeNull());
  expect(sent).toHaveBeenCalledTimes(1);
  expect(search.mock.calls).toEqual([['하']]);
  expect(members).toHaveBeenCalledTimes(status === 404 ? 1 : 0);
  await act(async () => {
    old.resolve(reply([invite]));
    await before;
  });
  expect(pending()).toBeNull();
  await userEvent.click(input());
  await userEvent.keyboard('{ArrowDown}');
  expect(await screen.findByRole('option')).toHaveTextContent('하나');
});

it('취소 중에는 같은 초대만 막고 실패하면 그 자리에서 다시 취소한다', async () => {
  const other = { ...invite, inviteId: 'j', invitee: candidate('두리').user };
  const { cancel, sent } = setup(reply([invite, other]));
  const response = Promise.withResolvers<Response>();
  cancel.mockReturnValueOnce(response.promise);
  const button = await cancelButton('두리');
  await userEvent.click(button);
  await waitFor(() => expect(button.matches(':disabled, [aria-disabled="true"]')).toBe(true));
  expect(await cancelButton()).toBeEnabled();
  expect(await cancelButton()).not.toHaveAttribute('aria-disabled', 'true');
  fireEvent.click(button);
  expect(cancel.mock.calls).toEqual([['/api/organizations/' + admin.id + '/invites/j']]);
  response.resolve(reply(null, 500));
  expect(await screen.findByText(failed)).toBeVisible();
  sent.mockResolvedValue(reply([invite]));
  await userEvent.click(button);
  expect(await screen.findByText('두리 님에게 보낸 초대를 취소했어요')).toBeVisible();
  await waitFor(() => expect(pending()).not.toHaveTextContent('두리'));
  expect(pending()).toHaveTextContent('하나');
  expect(cancel).toHaveBeenCalledTimes(2);
});

it('취소가 403/9003이면 권한을 다시 확인하는 동안에도 도구를 숨긴다', async () => {
  const { read, cancel } = setup(reply([invite]));
  const next = Promise.withResolvers<Response>();
  read.mockReturnValue(next.promise);
  cancel.mockResolvedValue(reply(null, 403, 9003));
  await userEvent.click(await cancelButton());
  expect(await screen.findByText('조직 관리자만 할 수 있어요')).toBeVisible();
  await waitFor(() => expect(read).toHaveBeenCalled());
  await waitFor(() => expect(pending()).toBeNull());
  expect(screen.queryByRole('combobox')).toBeNull();
  await act(async () => next.resolve(reply(createOrganization({ viewerRole: 'MEMBER' }))));
  expect(screen.queryByRole('combobox')).toBeNull();
});

it('취소가 401이면 내 정보를 다시 확인하고 보낸 초대를 숨긴다', async () => {
  const { me, cancel } = setup(reply([invite]));
  const denied = reply(null, 401);
  denied.clone = () => denied;
  cancel.mockResolvedValue(denied);
  me.mockResolvedValue(denied);
  await userEvent.click(await cancelButton());
  await waitFor(() => expect(me).toHaveBeenCalled());
  await waitFor(() => expect(pending()).toBeNull());
  expect(screen.queryByRole('combobox')).toBeNull();
});

it.each(['계정 전환', '로그아웃', 401, 500])(
  '%s 뒤에는 이전 관리자의 취소 응답이 뒤늦게 도착해도 알리지 않는다',
  async (event) => {
    const { client, sent, cancel } = setup(reply([invite]));
    const late = Promise.withResolvers<Response>();
    cancel.mockReturnValue(late.promise);
    await userEvent.click(await cancelButton());
    await waitFor(() => expect(cancel).toHaveBeenCalledTimes(1));
    const queryKey = getMeQueryKey();
    const other = { ...invite, inviteId: 'j', invitee: candidate('두리').user };
    sent.mockResolvedValue(reply([other]));
    if (typeof event === 'number') {
      await client.prefetchQuery({
        queryKey,
        staleTime: 0,
        queryFn: () => Promise.reject(new ApiError({ httpStatus: event })),
      });
      expect(client.getQueryData(queryKey)).toMatchObject({ data: { id: 'me' } });
    } else client.setQueryData(queryKey, { data: event === '로그아웃' ? null : { id: 'next' } });
    if (event === '계정 전환') expect(await cancelButton('두리')).toBeEnabled();
    else await waitFor(() => expect(screen.queryByRole('combobox')).toBeNull());
    expect(screen.queryByRole('button', { name: '하나 님 초대 취소' })).toBeNull();
    late.resolve(reply(null, event === 500 ? 500 : 204));
    await waitFor(() => expect(client.isMutating()).toBe(0));
    expect(screen.queryByText(cancelled)).toBeNull();
    expect(screen.queryByText(failed)).toBeNull();
    if (event === '계정 전환') expect(await cancelButton('두리')).toBeEnabled();
    else expect(pending()).toBeNull();
  },
);

const trigger = () => screen.queryByRole('button', { name: '목록 열기' });

it('초대 검색어가 없을 때는 목록 열기 버튼이 없다', async () => {
  const { search } = setup();
  expect(trigger()).toBeNull();
  await userEvent.type(input(), '  ');
  expect(trigger()).toBeNull();
  expect(search).not.toHaveBeenCalled();
});

it('검색 중에는 닫은 후보 목록을 다시 열 수 있고 사람을 고르면 열기 버튼이 사라진다', async () => {
  const user = userEvent.setup();
  setup();
  await user.type(input(), 'solo');
  await screen.findByRole('option');
  await user.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
  await user.click(screen.getByRole('button', { name: '목록 열기' }));
  await user.click(await screen.findByRole('option'));
  expect(input()).toHaveValue('하나');
  expect(trigger()).toBeNull();
});

it('검색에 실패하면 열 수 없는 목록 대신 다시 시도 버튼을 제공한다', async () => {
  const { search } = setup();
  search.mockResolvedValue(reply(null, 500));
  await userEvent.type(input(), 'solo');
  expect(await screen.findByRole('button', { name: '다시 시도' })).toBeEnabled();
  expect(trigger()).toBeNull();
});

it.each([201, 500])('키보드로 초대를 보내면 전송 중과 %s 응답 뒤에 검색 칸에 초점이 있다', async (status) => {
  const { post } = setup();
  const user = userEvent.setup();
  const response = Promise.withResolvers<Response>();
  post.mockReturnValue(response.promise);
  await user.type(input(), 'solo');
  await screen.findByRole('option');
  await user.keyboard('{ArrowDown}{Enter}');
  await user.tab();
  if (document.activeElement !== send()) await user.tab();
  expect(send()).toHaveFocus();
  await user.keyboard('{Enter}');
  await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
  expect(input()).toHaveFocus();
  expect(send()).toBeDisabled();
  await user.keyboard('x');
  expect(input()).toHaveValue('하나');
  response.resolve(reply([{ inviteeUserId: first.user.id, result: 'INVITED' }], status));
  if (status === 201) await waitFor(() => expect(input()).toHaveValue(''));
  else await waitFor(() => expect(send()).toBeEnabled());
  expect(input()).toHaveFocus();
});

it('전송 중 다른 곳으로 옮긴 초점은 응답 뒤에 가져오지 않는다', async () => {
  const { post } = setup(reply([invite]));
  const response = Promise.withResolvers<Response>();
  post.mockReturnValue(response.promise);
  await selectPerson();
  send().focus();
  await userEvent.keyboard('{Enter}');
  const cancel = await cancelButton();
  cancel.focus();
  response.resolve(reply([{ inviteeUserId: first.user.id, result: 'INVITED' }], 201));
  await waitFor(() => expect(input()).toHaveValue(''));
  expect(cancel).toHaveFocus();
});
