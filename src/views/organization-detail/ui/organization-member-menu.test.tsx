import { QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { getOrganizationMembersQueryKey } from '@/entities/organization';
import { createOrganizationMember } from '@/entities/organization/testing/create-organization-member';
import { getMeQueryKey } from '@/entities/user';
import { reply } from '@/features/organization-join-request/testing/mock-join-request';
import { ApiError } from '@/shared/api/api-error';
import { refreshCachedBlockFilteredLists } from '@/shared/api/refresh-cached-lists';
import { stubViewportWidth } from '@/shared/lib/stub-viewport-width';
import { toast, Toaster } from '@/shared/ui/toast';
import {
  admin,
  lastAdmin,
  listReply,
  member,
  mockOrganizationMembership,
  otherAdmin,
  viewerId,
} from '@/views/organization-detail/testing/mock-organization-membership';
import { OrganizationDetailView } from '@/views/organization-detail/ui/organization-detail-view';

jest.mock('next/navigation', () => ({
  useRouter: () => ({}),
  useSearchParams: () => new URLSearchParams('tab=members'),
}));
const originalFetch = global.fetch;
const promote = '관리자로 바꾸기';
const remove = '내보내기';
const demote = '멤버로 바꾸기';
const button = (name: string) => screen.getByRole('button', { name });
const team = [lastAdmin[0], otherAdmin, createOrganizationMember('두리', 'MEMBER')];

function setup(known = true) {
  stubViewportWidth(390);
  const { client, members, read } = mockOrganizationMembership(admin);
  if (!known) client.removeQueries({ queryKey: getMeQueryKey() });
  members.mockResolvedValue(listReply(team));
  const fallback = global.fetch;
  const change = jest.fn<Promise<Response>, [string, string, unknown]>().mockResolvedValue(reply(200));
  const search = jest.fn(async () => listReply([]));
  const path = '/api/organizations/' + admin.id;
  const target = path + '/members/';
  global.fetch = async (url, init) => {
    const route = new URL(String(url)).pathname;
    if (route === '/api/users/me') return reply(500);
    if (route === path + '/invites') return listReply([]);
    if (route === path + '/invite-candidates') return search();
    if (route.startsWith(target))
      return change(
        init?.method ?? '',
        decodeURIComponent(route.slice(target.length)),
        init?.body ? JSON.parse(String(init.body)) : null,
      );
    return fallback(url, init);
  };
  render(
    <QueryClientProvider client={client}>
      <OrganizationDetailView organizationId={admin.id} />
      <Toaster />
    </QueryClientProvider>,
  );
  return { client, change, members, read, search };
}

afterEach(() => {
  global.fetch = originalFetch;
  toast.dismiss();
});

async function choose(name: string, action: string) {
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: name + ' 님 관리' }));
  await user.click(await screen.findByRole('menuitem', { name: action }));
}
async function noTools() {
  await screen.findByRole('tab', { name: '멤버', selected: true });
  await waitFor(() => expect(screen.queryByRole('tab', { name: '가입 요청' })).toBeNull());
  expect(screen.queryByRole('button', { name: /님 관리$/ })).toBeNull();
  expect(screen.queryByRole('combobox')).toBeNull();
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
}

it('멤버를 바로 승격하고 처리 중 그 줄만 잠근 뒤 멤버와 조직을 다시 읽는다', async () => {
  const { client, change, read, members } = setup();
  await screen.findByRole('button', { name: '두리 님 관리' });
  const old = Promise.withResolvers<Response>();
  members.mockReturnValueOnce(old.promise);
  const before = client.refetchQueries({ queryKey: getOrganizationMembersQueryKey(admin.id) });
  const promoted = createOrganizationMember('두리', 'ADMIN');
  members.mockResolvedValue(listReply([...team.slice(0, 2), promoted]));
  const response = Promise.withResolvers<Response>();
  change.mockReturnValue(response.promise);
  await choose('두리', promote);
  expect(change.mock.calls).toEqual([['PATCH', '두리', { role: 'ADMIN' }]]);
  await waitFor(() => expect(button('두리 님 관리')).toBeDisabled());
  expect(button('other 님 관리')).toBeEnabled();
  members.mockClear();
  response.resolve(reply(200));
  expect(await screen.findByText('두리 님을 관리자로 바꿨어요')).toBeVisible();
  expect(members).toHaveBeenCalled();
  expect(read).toHaveBeenCalled();
  await act(async () => {
    old.resolve(listReply(team));
    await before;
  });
  await waitFor(() => expect(screen.getByRole('link', { name: /두리/ })).toHaveTextContent('역할 관리자'));
});

it('내 강등만 확인하고 관리 도구가 사라져도 멤버 탭에 머문다', async () => {
  const { change, read, members } = setup();
  const response = Promise.withResolvers<Response>();
  change.mockReturnValue(response.promise);
  await choose(viewerId, demote);
  const dialog = await screen.findByRole('alertdialog', { name: '내 역할을 멤버로 바꿀까요?' });
  expect(change).not.toHaveBeenCalled();
  read.mockResolvedValue(reply(200, 200, member));
  members.mockClear();
  await userEvent.click(within(dialog).getByRole('button', { name: demote }));
  expect(change.mock.calls).toEqual([['PATCH', viewerId, { role: 'MEMBER' }]]);
  expect(button('취소')).toBeDisabled();
  expect(button(demote)).toBeDisabled();
  response.resolve(reply(200));
  expect(await screen.findByText(viewerId + ' 님을 멤버로 바꿨어요')).toBeVisible();
  await noTools();
  expect(screen.getByRole('tab', { name: '멤버', selected: true })).toBeVisible();
  expect(members).toHaveBeenCalled();
});

it.each([remove, demote, '차단'])('%s 뒤에는 멤버와 후보, 조직을 다시 읽는다', async (action) => {
  const { client, search, change, read, members } = setup();
  await userEvent.type(await screen.findByRole('combobox'), 's');
  await waitFor(() => expect(search).toHaveBeenCalled());
  await userEvent.keyboard('{Escape}');
  members.mockClear();
  search.mockClear();
  if (action === '차단') await act(() => refreshCachedBlockFilteredLists(client));
  else if (action === remove) {
    await choose('other', remove);
    const dialog = await screen.findByRole('alertdialog', { name: 'other 님을 조직에서 내보낼까요?' });
    expect(dialog).toHaveAccessibleDescription('other 님이 쓴 조직 글은 조직에 남아요.');
    expect(change).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole('button', { name: '취소' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(change).not.toHaveBeenCalled();
    await choose('other', remove);
    const response = Promise.withResolvers<Response>();
    change.mockReturnValue(response.promise);
    members.mockResolvedValue(listReply(team.filter(({ user }) => user.id !== 'other')));
    await userEvent.click(await screen.findByRole('button', { name: remove }));
    expect(change.mock.calls).toEqual([['DELETE', 'other', null]]);
    expect(button(remove)).toBeDisabled();
    expect(button('취소')).toBeDisabled();
    await userEvent.click(button(remove));
    expect(change).toHaveBeenCalledTimes(1);
    response.resolve(reply(204));
    expect(await screen.findByText('other 님을 내보냈어요')).toBeVisible();
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    await waitFor(() => expect(screen.queryByRole('link', { name: /other/ })).toBeNull());
    expect(screen.getByRole('link', { name: /두리/ })).toBeVisible();
  } else {
    await choose('other', demote);
    expect(await screen.findByText('other 님을 멤버로 바꿨어요')).toBeVisible();
    expect(change.mock.calls).toEqual([['PATCH', 'other', { role: 'MEMBER' }]]);
  }
  await waitFor(() => expect(search).toHaveBeenCalled());
  expect(read).toHaveBeenCalled();
  expect(members).toHaveBeenCalled();
});

describe.each([demote, remove])('%s 실패', (action) => {
  it.each([
    [409, 9005, '마지막 관리자는 바꾸거나 내보낼 수 없어요'],
    [404, 9004, '이미 조직을 나간 사람이에요'],
    [403, 9003, '조직 관리자만 할 수 있어요'],
    [500, 998, (action === remove ? '내보내지' : '역할을 바꾸지') + ' 못했어요. 잠시 후 다시 시도해 주세요.'],
  ] as const)('%i/%i 안내와 갱신', async (status, code, message) => {
    const { read, members, change } = setup();
    change.mockResolvedValue(reply(status, code));
    if (status === 403) read.mockResolvedValue(reply(200, 200, member));
    await screen.findByRole('button', { name: 'other 님 관리' });
    members.mockClear();
    await choose('other', action);
    if (action === remove) await userEvent.click(await screen.findByRole('button', { name: remove }));
    expect(await screen.findByText(message)).toBeVisible();
    if (action === remove) await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    if (status === 409 || status === 404) expect(members).toHaveBeenCalled();
    if (status === 403 || status === 409) expect(read).toHaveBeenCalled();
    if (status === 403) await noTools();
  });
});

describe.each(['역할 변경', remove])('%s 도중 계정 변경', (action) => {
  it.each(['계정 전환', '로그아웃', 401, 500])('%s 때 열린 확인 창을 닫고 이전 권한을 쓰지 않는다', async (event) => {
    const { client, read, change } = setup();
    if (action === remove) await choose('두리', remove);
    else await choose(viewerId, demote);
    await screen.findByRole('alertdialog');
    const queryKey = getMeQueryKey();
    read.mockResolvedValue(reply(200, 200, member));
    if (typeof event === 'number')
      await client.prefetchQuery({
        queryKey,
        staleTime: 0,
        queryFn: () => Promise.reject(new ApiError({ httpStatus: event })),
      });
    else client.setQueryData(queryKey, { data: event === '로그아웃' ? null : { id: '두리' } });
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    if (event === 500) expect(read).not.toHaveBeenCalled();
    else await waitFor(() => expect(read).toHaveBeenCalled());
    await noTools();
    if (event === 500) {
      expect(screen.queryByRole('link', { name: '조직 수정' })).toBeNull();
      expect(screen.getByRole('list', { name: '조직 멤버' })).toBeVisible();
    }
    if (event !== '계정 전환') expect(screen.queryByText('나')).toBeNull();
    expect(change).not.toHaveBeenCalled();
  });

  it('앞 계정의 늦은 응답은 새 계정에 알리거나 관리 도구를 되살리지 않는다', async () => {
    const { client, change, read } = setup();
    const late = Promise.withResolvers<Response>();
    change.mockReturnValue(late.promise);
    await choose('두리', action === remove ? remove : promote);
    if (action === remove) await userEvent.click(await screen.findByRole('button', { name: remove }));
    await waitFor(() => expect(change).toHaveBeenCalledTimes(1));
    read.mockResolvedValue(reply(200, 200, member));
    client.setQueryData(getMeQueryKey(), { data: { id: '다른계정' } });
    await waitFor(() => expect(screen.getByTestId('organization-viewer-role')).toHaveTextContent('내 역할 멤버'));
    late.resolve(reply(action === remove ? 204 : 200));
    await waitFor(() => expect(client.isMutating()).toBe(0));
    expect(screen.queryByText('두리 님을 관리자로 바꿨어요')).toBeNull();
    expect(screen.queryByText('두리 님을 내보냈어요')).toBeNull();
    await noTools();
  });
});

it('내 정보를 처음부터 확인하지 못하면 공개 목록만 보이고 이전 관리자 권한을 쓰지 않는다', async () => {
  const { client, read } = setup(false);
  await waitFor(() => expect(client.getQueryState(getMeQueryKey())?.status).toBe('error'));
  await screen.findByRole('list', { name: '조직 멤버' });
  await noTools();
  expect(screen.queryByRole('link', { name: '조직 수정' })).toBeNull();
  expect(read).not.toHaveBeenCalled();
});
