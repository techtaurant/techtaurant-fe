import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { getOrganizationQueryKey, useGetOrganization } from '@/entities/organization';
import { createOrganization } from '@/entities/organization/testing/create-organization';
import { getMeQueryKey } from '@/entities/user';
import { OrganizationMemberInvite } from '@/features/organization-invite/ui/organization-member-invite';
import { ApiError } from '@/shared/api/api-error';
import type { OrganizationInviteCandidateResponse } from '@/shared/api/generated';
import { refreshCachedBlockFilteredLists, refreshCachedSearchUserLists } from '@/shared/api/refresh-cached-lists';
import { stubViewportWidth } from '@/shared/lib/stub-viewport-width';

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
  return data && <OrganizationMemberInvite organization={data} />;
}

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  client.setQueryData(getMeQueryKey(), { data: { id: 'me' } });
  client.setQueryData(getOrganizationQueryKey(admin.id), { data: admin });
  const search = jest.fn<Promise<Response>, [string | null]>().mockResolvedValue(reply([first]));
  const read = jest.fn(async () => reply(createOrganization({ viewerRole: 'MEMBER' })));
  global.fetch = async (url, init) => {
    const { pathname, searchParams } = new URL(String(url));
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
      </QueryClientProvider>,
    );
  return { client, search, read, open, view: open() };
}

beforeEach(() => stubViewportWidth(390));
afterEach(() => {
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
  const { search, client } = setup();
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
