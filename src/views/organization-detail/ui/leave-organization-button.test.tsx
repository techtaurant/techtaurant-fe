import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { createOrganization } from '@/entities/organization/testing/create-organization';
import { getMeQueryKey } from '@/entities/user';
import { reply } from '@/features/organization-join-request/testing/mock-join-request';
import { useGetMembersApi, useGetOrganizationSeriesApi, useGetUserOrganizationsApi } from '@/shared/api/generated';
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
  useRouter: () => ({ push: jest.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const originalFetch = global.fetch;
const success = `${member.name}에서 나왔어요`;
const leaveButton = () => screen.getByRole('button', { name: '나가기' });
const confirm = (dialog: HTMLElement) => within(dialog).getByRole('button', { name: '나가기' });
const expectClosed = () => waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());

async function openDialog() {
  await userEvent.setup().click(leaveButton());
  return screen.findByRole('alertdialog', { name: `${member.name}에서 나갈까요?` });
}

function openPage(organization = member) {
  stubViewportWidth(390);
  const api = mockOrganizationMembership(organization);
  render(
    <QueryClientProvider client={api.client}>
      <OrganizationDetailView organizationId={organization.id} />
      <Toaster />
    </QueryClientProvider>,
  );
  return api;
}

afterEach(() => {
  global.fetch = originalFetch;
  toast.dismiss();
});

it.each([
  ['일반 멤버', member],
  ['두 관리자 중 한 명', admin],
] as const)(
  '%s일 때 확인을 연속해서 눌러도 내 아이디로 한 번만 나가고 관련 목록을 다시 읽는다',
  async (_, organization) => {
    const { client, read, members, series, organizations, leave } = openPage(organization);
    const roster = renderHook(() => useGetMembersApi(organization.id, {}, client));
    renderHook(() => useGetOrganizationSeriesApi(organization.id, {}, client));
    const profile = renderHook(() => useGetUserOrganizationsApi(viewerId, {}, client));
    const response = Promise.withResolvers<Response>();
    leave.mockReturnValue(response.promise);
    await waitFor(() => expect(leaveButton()).toBeEnabled());
    const submit = confirm(await openDialog());
    await waitFor(() => expect(client.isFetching()).toBe(0));
    await waitFor(() => expect(profile.result.current.data?.data).toMatchObject([{ id: organization.id }]));
    await waitFor(() => expect(roster.result.current.data?.data).toHaveLength(2));
    const queries = [read, members, series, organizations];
    for (const query of queries) query.mockClear();
    read.mockResolvedValue(reply(200, 200, createOrganization()));
    members.mockResolvedValue(listReply([otherAdmin]));
    organizations.mockResolvedValue(listReply([]));
    expect(leave).not.toHaveBeenCalled();

    fireEvent.click(submit);
    fireEvent.click(submit);
    await waitFor(() => expect(leave).toHaveBeenCalledTimes(1));
    expect(leave).toHaveBeenCalledWith(`/api/organizations/${organization.id}/members/${viewerId}`);
    expect(screen.queryByText(success)).toBeNull();
    for (const query of queries) expect(query).not.toHaveBeenCalled();
    await act(async () => response.resolve(reply(204)));

    expect(await screen.findByText(success)).toBeVisible();
    await expectClosed();
    expect(await screen.findByRole('button', { name: '가입 요청' })).toBeEnabled();
    expect(screen.queryByTestId('organization-viewer-role')).toBeNull();
    for (const query of queries) await waitFor(() => expect(query).toHaveBeenCalled());
    await waitFor(() => expect(roster.result.current.data?.data).toEqual([otherAdmin]));
    await waitFor(() => expect(profile.result.current.data?.data).toEqual([]));
    expect(leave).toHaveBeenCalledTimes(1);
  },
);

it.each([
  ['가입 요청을 받는 조직', '가입 요청이나 초대', '취소 버튼', true],
  ['초대 전용 조직', '초대', 'Esc 키', false],
] as const)(
  '%s은 재가입에 %s가 필요하다고 알리고 %s 입력으로 취소하면 나가지 않는다',
  async (_, requirement, cancel, isAcceptingJoinRequests) => {
    const { leave } = openPage({ ...member, isAcceptingJoinRequests });
    const dialog = await openDialog();
    expect(dialog).toHaveAccessibleDescription(
      `내가 쓴 조직 글은 조직에 남아요. 다시 들어오려면 ${requirement}가 필요해요.`,
    );

    const user = userEvent.setup();
    if (cancel === '취소 버튼') await user.click(within(dialog).getByRole('button', { name: '취소' }));
    else await user.keyboard('{Escape}');

    await expectClosed();
    expect(leave).not.toHaveBeenCalled();
    expect(leaveButton()).toBeEnabled();
  },
);

it('관리자가 둘일 때 나가려다 마지막 관리자가 되면 확인 창을 닫고 다시 나가지 못하게 한다', async () => {
  const { members, leave } = openPage(admin);
  await waitFor(() => expect(leaveButton()).toBeEnabled());
  const dialog = await openDialog();
  members.mockClear().mockResolvedValue(listReply(lastAdmin));
  leave.mockResolvedValue(reply(409, 9005));

  fireEvent.click(confirm(dialog));

  await expectClosed();
  expect(leave).toHaveBeenCalledWith(`/api/organizations/${admin.id}/members/${viewerId}`);
  await waitFor(() => expect(members).toHaveBeenCalled());
  await waitFor(() => expect(leaveButton()).toHaveAccessibleDescription(/^마지막 관리자라/));
  expect(leaveButton()).toBeDisabled();
  expect(screen.queryByText(success)).toBeNull();
});

it('이미 내보내진 경우 창을 닫고 조직과 멤버를 다시 읽어 가입 요청을 보인다', async () => {
  const { client, read, members, leave } = openPage();
  renderHook(() => useGetMembersApi(member.id, {}, client));
  const dialog = await openDialog();
  await waitFor(() => expect(client.isFetching()).toBe(0));
  members.mockClear().mockResolvedValue(listReply([otherAdmin]));
  read.mockClear().mockResolvedValue(reply(200, 200, createOrganization()));
  leave.mockResolvedValue(reply(404, 9004));

  fireEvent.click(confirm(dialog));

  await expectClosed();
  expect(await screen.findByRole('button', { name: '가입 요청' })).toBeEnabled();
  expect(read).toHaveBeenCalled();
  await waitFor(() => expect(members).toHaveBeenCalled());
  expect(screen.queryByTestId('organization-viewer-role')).toBeNull();
  expect(screen.queryByText(success)).toBeNull();
});

it('서버 오류가 나면 실패를 알리고 멤버로 남아 다시 시도할 수 있다', async () => {
  const { leave, read } = openPage();
  leave.mockResolvedValueOnce(reply(500, 998));

  fireEvent.click(confirm(await openDialog()));

  expect(await screen.findByText('조직을 나가지 못했어요. 잠시 후 다시 시도해 주세요.')).toBeVisible();
  expect(screen.queryByText(success)).toBeNull();
  expect(screen.getByTestId('organization-viewer-role')).toHaveTextContent('내 역할 멤버');
  read.mockResolvedValue(reply(200, 200, createOrganization()));
  fireEvent.click(confirm(screen.queryByRole('alertdialog') ?? (await openDialog())));
  expect(await screen.findByText(success)).toBeVisible();
  expect(leave).toHaveBeenCalledTimes(2);
});

it('확인 중 다른 멤버 계정으로 전환하면 이전 창을 닫고 새로 확인한 계정만 나간다', async () => {
  const { client, read, leave } = openPage();
  await openDialog();

  client.setQueryData(getMeQueryKey(), { data: { id: 'next' } });

  await waitFor(() => expect(read).toHaveBeenCalled());
  await expectClosed();
  expect(leave).not.toHaveBeenCalled();
  await screen.findByRole('button', { name: '나가기' });
  read.mockResolvedValue(reply(200, 200, createOrganization()));
  fireEvent.click(confirm(await openDialog()));
  expect(await screen.findByText(success)).toBeVisible();
  expect(leave.mock.calls).toEqual([[`/api/organizations/${member.id}/members/next`]]);
});
