import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { getOrganizationQueryKey, useGetOrganization, useGetOrganizationMembers } from '@/entities/organization';
import { createOrganization } from '@/entities/organization/testing/create-organization';
import { createOrganizationMember } from '@/entities/organization/testing/create-organization-member';
import { getMeQueryKey } from '@/entities/user';
import { mockJoinRequest, reply } from '@/features/organization-join-request/testing/mock-join-request';
import { OrganizationJoinRequestList } from '@/features/organization-join-request/ui/organization-join-request-list';
import { ApiError } from '@/shared/api/api-error';
import { getGetPendingInvitesApiQueryKey } from '@/shared/api/generated';
import { refreshCachedBlockFilteredLists } from '@/shared/api/refresh-cached-lists';
import { stubViewportWidth } from '@/shared/lib/stub-viewport-width';
import { toast, Toaster } from '@/shared/ui/toast';

const admin = createOrganization({ viewerRole: 'ADMIN' });
const requester = (id: string, name: string) => ({ ...createOrganizationMember(id, 'MEMBER').user, name });
const first = {
  joinRequestId: 'r1',
  requester: requester('one', '하나'),
  requestedAt: '2026-12-20T03:00:00Z',
  message: '함께하고 싶어요',
};
const second = {
  joinRequestId: 'r2',
  requester: requester('two', '두리'),
  requestedAt: '2026-12-19T03:00:00Z',
  message: null,
};
const list = (...data: unknown[]) =>
  Object.assign(reply(200), { json: async () => ({ status: 200, data, message: '' }) });

const originalFetch = global.fetch;
const approve = '하나 님 가입 요청 승인';
const reject = '하나 님 가입 요청 거절';
const empty = '기다리는 가입 요청이 없어요';
const button = (name: string) => screen.getByRole('button', { name });

function Review() {
  const { data } = useGetOrganization(admin.id);
  useGetOrganizationMembers(admin.id, true);
  return data && <OrganizationJoinRequestList organization={data} />;
}

function setup(organization = admin, initial: Response = list(first, second)) {
  const { client, read } = mockJoinRequest(organization);
  const fallback = global.fetch;
  const pending = jest.fn(async () => initial);
  const members = jest.fn(async () => list());
  const post = jest.fn<Promise<Response>, [string]>().mockResolvedValue(reply(200));
  const path = `/api/organizations/${admin.id}/join-requests`;
  global.fetch = async (url, init) => {
    const route = new URL(String(url)).pathname;
    if (init?.method === 'GET' && route === path) return pending();
    if (init?.method === 'GET' && route === `/open-api/organizations/${admin.id}/members`) return members();
    if (init?.method === 'POST' && route.startsWith(path + '/')) return post(route.slice(path.length + 1));
    return fallback(url, init);
  };
  const open = () =>
    render(
      <QueryClientProvider client={client}>
        <Review />
        <Toaster />
      </QueryClientProvider>,
    );
  return { client, read, pending, members, post, open, view: open() };
}

beforeEach(() => stubViewportWidth(390));
afterEach(() => {
  toast.dismiss();
  global.fetch = originalFetch;
});

it('초대 전용으로 바뀌어도 기존 요청의 이름에만 링크를 걸고 남긴 말은 해당 줄에만 보인다', async () => {
  setup({ ...admin, isAcceptingJoinRequests: false });

  const rows = within(await screen.findByRole('list', { name: '기다리는 가입 요청' })).getAllByRole('listitem');
  expect(within(rows[0]).getByRole('link', { name: '하나' })).toHaveAttribute('href', '/users/one');
  expect(rows[0]).toHaveTextContent('@user-one');
  expect(rows[0]).toHaveTextContent(first.message);
  expect(rows[1]).toHaveTextContent('두리');
  expect(rows[1]).not.toHaveTextContent(first.message);
});

it('승인 중 그 줄만 잠그고 성공하면 요청과 멤버, 조직을 다시 읽는다', async () => {
  const { post, pending, members, read } = setup();
  const response = Promise.withResolvers<Response>();
  post.mockReturnValueOnce(response.promise);
  const target = await screen.findByRole('button', { name: approve });
  members.mockClear();
  pending.mockResolvedValue(list(second));

  fireEvent.click(target);
  await waitFor(() => expect(target).toBeDisabled());
  expect(button(reject)).toBeDisabled();
  expect(button('두리 님 가입 요청 승인')).toBeEnabled();
  expect(post.mock.calls).toEqual([['r1/approve']]);
  response.resolve(reply(200));

  expect(await screen.findByText('하나 님이 멤버가 됐어요')).toBeVisible();
  await waitFor(() => expect(screen.queryByRole('button', { name: approve })).toBeNull());
  expect(button('두리 님 가입 요청 승인')).toBeVisible();
  expect(members).toHaveBeenCalled();
  expect(read).toHaveBeenCalled();
});

it('승인하면 같은 조직에서 보낸 초대도 다시 읽게 한다', async () => {
  const { client } = setup();
  const key = [...getGetPendingInvitesApiQueryKey(admin.id), 'me'];
  client.setQueryData(key, []);
  fireEvent.click(await screen.findByRole('button', { name: approve }));
  await waitFor(() => expect(client.getQueryState(key)?.isInvalidated).toBe(true));
});

it('거절을 취소하면 보내지 않고 확인하면 거절한 뒤 목록을 다시 읽는다', async () => {
  const { post, pending } = setup();
  fireEvent.click(await screen.findByRole('button', { name: reject }));
  const dialog = await screen.findByRole('alertdialog', { name: '하나 님의 가입 요청을 거절할까요?' });
  fireEvent.click(within(dialog).getByRole('button', { name: '취소' }));
  await waitFor(() => expect(dialog).not.toBeInTheDocument());
  expect(post).not.toHaveBeenCalled();

  pending.mockResolvedValue(list());
  fireEvent.click(button(reject));
  fireEvent.click(await screen.findByRole('button', { name: '거절' }));

  expect(await screen.findByText('하나 님의 가입 요청을 거절했어요')).toBeVisible();
  expect(post.mock.calls).toEqual([['r1/reject']]);
  expect(await screen.findByText(empty)).toBeVisible();
});

it.each([
  [409, 9014],
  [404, 9013],
])('승인할 수 없는 요청이면 이유를 알리고 다시 읽는다 (%i/%i)', async (status, code) => {
  const { post, pending } = setup();
  post.mockResolvedValue(reply(status, code));
  const target = await screen.findByRole('button', { name: approve });
  pending.mockResolvedValue(list());

  fireEvent.click(target);

  expect(await screen.findByText('이미 처리된 요청이에요')).toBeVisible();
  expect(await screen.findByText(empty)).toBeVisible();
});

it('승인이 500이면 실패를 알리고 다시 승인할 수 있다', async () => {
  const { post } = setup();
  post.mockResolvedValue(reply(500));

  fireEvent.click(await screen.findByRole('button', { name: approve }));

  expect(await screen.findByText('요청을 승인하지 못했어요. 잠시 후 다시 시도해 주세요.')).toBeVisible();
  expect(button(approve)).toBeEnabled();
});

it('승인 중 관리자 권한을 잃으면 조직을 다시 읽고 목록을 숨긴다', async () => {
  const { post, read } = setup();
  post.mockResolvedValue(reply(403, 9003));
  read.mockResolvedValue(reply(200, 200, createOrganization({ viewerRole: 'MEMBER' })));

  fireEvent.click(await screen.findByRole('button', { name: approve }));

  await waitFor(() => expect(read).toHaveBeenCalled());
  await waitFor(() => expect(screen.queryByText(first.message)).toBeNull());
});

it.each([true, false])('빈 목록의 안내와 멤버 초대 링크를 보인다 (가입 요청 허용 %s)', async (accepting) => {
  setup({ ...admin, isAcceptingJoinRequests: accepting }, list());

  expect(await screen.findByText(accepting ? empty : '초대로만 가입하는 조직이에요')).toBeVisible();
  expect(screen.getByRole('link', { name: '멤버 초대하기' })).toHaveAttribute('href', `/orgs/${admin.id}?tab=members`);
});

it('조회 실패 후 다시 읽는 동안 버튼과 초점을 유지하고 중복 요청을 막는다', async () => {
  const { pending } = setup(admin, reply(500));
  const response = Promise.withResolvers<Response>();
  pending.mockReturnValueOnce(response.promise);
  const user = userEvent.setup();
  expect(await screen.findByText('가입 요청을 불러오지 못했어요.')).toBeVisible();
  const retry = button('다시 시도');

  await user.click(retry);
  await waitFor(() => expect(retry).toHaveAttribute('aria-disabled', 'true'));
  expect(button('다시 시도')).toBe(retry);
  expect(retry).toHaveFocus();
  await user.keyboard('{Enter}');

  expect(pending).toHaveBeenCalledTimes(2);
  response.resolve(list(first));
  expect(await screen.findByText(first.message)).toBeVisible();
});

it('차단하면 열려 있는 요청 목록을 다시 읽어 서버 결과를 반영한다', async () => {
  const { pending, client } = setup();
  await screen.findByText(first.message);
  pending.mockResolvedValue(list(second));

  await act(() => refreshCachedBlockFilteredLists(client));

  await waitFor(() => expect(screen.queryByText(first.message)).toBeNull());
  expect(button('두리 님 가입 요청 승인')).toBeVisible();
});

it('가입 요청을 공개로 전환한 뒤 복귀하면 삭제와 이름 수정을 반영한다', async () => {
  const { pending, client, open, view } = setup({ ...admin, isAcceptingJoinRequests: false });
  await screen.findByText(first.message);
  view.unmount();
  client.setQueryData(getOrganizationQueryKey(admin.id), { data: admin });
  pending.mockResolvedValue(list({ ...second, requester: { ...second.requester, name: '새 이름' } }));

  open();
  expect(await screen.findByRole('link', { name: '새 이름' })).toBeVisible();
  expect(screen.queryByText(first.message)).toBeNull();
});

it('관리자 계정이 바뀌면 응답 대기 중에도 앞 계정의 요청을 숨긴다', async () => {
  const { pending, client } = setup();
  await screen.findByText(first.message);
  const response = Promise.withResolvers<Response>();
  pending.mockReturnValueOnce(response.promise);

  client.setQueryData(getMeQueryKey(), { data: { id: 'other' } });

  await waitFor(() => expect(pending).toHaveBeenCalledTimes(2));
  expect(screen.queryByText(first.message)).toBeNull();
  response.resolve(list());
  expect(await screen.findByText(empty)).toBeVisible();
});

it.each(['로그아웃', '401'])('%s 뒤에는 목록을 감추고 다시 로그인하면 새로 읽는다', async (reason) => {
  const { client, pending } = setup();
  await screen.findByText(first.message);
  const queryKey = getMeQueryKey();

  if (reason === '로그아웃') client.setQueryData(queryKey, { data: null });
  else {
    const queryFn = () => Promise.reject(new ApiError({ httpStatus: 401 }));
    await expect(client.fetchQuery({ queryKey, staleTime: 0, queryFn })).rejects.toBeInstanceOf(ApiError);
  }

  await waitFor(() => expect(screen.queryByText(first.message)).toBeNull());
  expect(pending).toHaveBeenCalledTimes(1);
  pending.mockResolvedValue(list());
  client.setQueryData(queryKey, { data: { id: 'me' } });
  expect(await screen.findByText(empty)).toBeVisible();
});
