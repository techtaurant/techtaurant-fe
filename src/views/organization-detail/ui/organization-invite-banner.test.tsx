import { focusManager, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { createOrganization } from '@/entities/organization/testing/create-organization';
import { getMeQueryKey } from '@/entities/user';
import { mockJoinRequest, reply } from '@/features/organization-join-request/testing/mock-join-request';
import { ApiError } from '@/shared/api/api-error';
import { type ReceivedOrganizationInviteResponse, useGetMembersApi } from '@/shared/api/generated';
import { stubViewportWidth } from '@/shared/lib/stub-viewport-width';
import { toast, Toaster } from '@/shared/ui/toast';
import { OrganizationDetailView } from '@/views/organization-detail/ui/organization-detail-view';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const originalFetch = global.fetch;
const organization = createOrganization({ isAcceptingJoinRequests: false });
const banner = () => screen.queryByRole('region', { name: '조직 초대' });
const button = (name: string) => screen.findByRole('button', { name });

function createInvite(organizationId = organization.id): ReceivedOrganizationInviteResponse {
  const invitedAt = Date.now() - 25 * 60 * 60 * 1000;
  return {
    inviteId: `invite-${organizationId}`,
    organizationId,
    organizationName: organization.name,
    inviter: {
      id: 'admin',
      name: organizationId === organization.id ? '코틀린김' : '다른 사람',
      handle: 'kotlin',
      isAgent: false,
    },
    role: 'MEMBER',
    invitedAt: new Date(invitedAt).toISOString(),
    expiresAt: new Date(invitedAt + 7 * 86400000).toISOString(),
  };
}

const list = (...data: ReceivedOrganizationInviteResponse[]): Response =>
  Object.assign(reply(200), { json: async () => ({ status: 200, data, message: '' }) });

function openPage({ loggedIn = true, twice = false, initial = list(createInvite('other'), createInvite()) } = {}) {
  stubViewportWidth(390);
  const { client, read } = mockJoinRequest(organization, loggedIn);
  const fallback = global.fetch;
  const invites = jest.fn(async () => initial);
  const members = jest.fn(async () => list());
  const respond = jest.fn<Promise<Response>, [string]>().mockResolvedValue(reply(200));
  global.fetch = async (url, init) => {
    const path = new URL(String(url)).pathname;
    if (init?.method === 'GET' && path === '/api/users/me/organization-invites') return invites();
    if (init?.method === 'GET' && path === `/open-api/organizations/${organization.id}/members`) return members();
    if (init?.method === 'POST') return respond(path);
    return fallback(url, init);
  };
  const mount = () =>
    render(
      <QueryClientProvider client={client}>
        <OrganizationDetailView organizationId={organization.id} />
        {twice && <OrganizationDetailView organizationId={organization.id} />}
        <input aria-label="검색" />
        <Toaster />
      </QueryClientProvider>,
    );
  return { client, read, invites, members, respond, mount, view: mount() };
}

afterEach(() => {
  focusManager.setFocused(undefined);
  jest.restoreAllMocks();
  global.fetch = originalFetch;
  toast.dismiss();
});

it('다른 조직의 초대만 있으면 조회를 마쳐도 배너가 없다', async () => {
  const { invites } = openPage({ initial: list(createInvite('other')) });

  expect(await button('초대로만 가입')).toBeDisabled();
  expect(invites).toHaveBeenCalled();
  expect(banner()).toBeNull();
});

it('로그인 전에는 초대를 읽지 않고 로그인하면 이 조직의 초대자와 시각, 두 버튼을 보인다', async () => {
  const { client, invites } = openPage({ loggedIn: false });
  expect(await button('초대로만 가입')).toBeDisabled();
  expect(invites).not.toHaveBeenCalled();
  expect(banner()).toBeNull();

  client.setQueryData(getMeQueryKey(), { data: { id: 'me' } });

  const region = await screen.findByRole('region', { name: '조직 초대' });
  expect(region).toHaveTextContent('코틀린김님이 이 조직에 초대했어요 · 어제');
  for (const name of ['수락', '거절']) expect(within(region).getByRole('button', { name })).toBeVisible();
});

it.each([
  ['수락', 200, 200, `${organization.name} 멤버가 됐어요`],
  ['거절', 200, 200, '초대를 거절했어요'],
  ['수락', 410, 9008, '만료된 초대예요. 관리자에게 다시 초대를 부탁해 주세요'],
  ['수락', 404, 9006, '이미 처리된 초대예요'],
  ['수락', 500, 998, '초대에 답하지 못했어요. 잠시 후 다시 시도해 주세요.'],
] as const)('%s 응답이 %i이면 결과를 알리고 초대 상태를 반영한다', async (action, status, code, message) => {
  const path = action === '수락' ? 'accept' : 'decline';
  const { client, invites, members, read, respond } = openPage();
  const accepted = action === '수락' && status === 200;
  renderHook(() => useGetMembersApi(organization.id, {}, client));
  const answer = await button(action);
  await waitFor(() => expect(client.isFetching()).toBe(0));
  if (accepted) read.mockResolvedValue(reply(200, 200, createOrganization({ viewerRole: 'MEMBER' })));
  respond.mockResolvedValue(reply(status, code));
  invites.mockClear().mockResolvedValue(list());
  members.mockClear();
  read.mockClear();

  fireEvent.click(answer);

  const notice = await screen.findByText(message);
  await waitFor(() => expect(notice).toBeVisible());
  expect(respond).toHaveBeenCalledWith(`/api/organization-invites/${createInvite().inviteId}/${path}`);
  if (status === 500) {
    expect(banner()).toBeVisible();
    return;
  }
  await waitFor(() => expect(banner()).toBeNull());
  await waitFor(() => expect(invites).toHaveBeenCalled());
  if (accepted || status === 404) await waitFor(() => expect(read).toHaveBeenCalled());
  if (accepted) await waitFor(() => expect(members).toHaveBeenCalled());
  if (status === 404) {
    expect(await button('초대로만 가입')).toBeDisabled();
    expect(screen.queryByRole('button', { name: '나가기' })).toBeNull();
  }
});

it.each(['계정 전환', '로그아웃', '내 정보 401'])('%s 뒤 이전 사람의 초대를 숨긴다', async (change) => {
  const { client, invites } = openPage();
  expect(await button('수락')).toBeVisible();
  const next = Promise.withResolvers<Response>();
  invites.mockClear().mockReturnValue(next.promise);

  if (change === '내 정보 401') {
    await client.prefetchQuery({
      queryKey: getMeQueryKey(),
      staleTime: 0,
      queryFn: () => Promise.reject(new ApiError({ httpStatus: 401 })),
    });
    expect(client.getQueryData(getMeQueryKey())).toMatchObject({ data: { id: 'me' } });
  } else client.setQueryData(getMeQueryKey(), { data: change === '로그아웃' ? null : { id: 'next' } });

  await waitFor(() => expect(banner()).toBeNull());
  await button('팔로우');
  if (change === '계정 전환') {
    await waitFor(() => expect(invites).toHaveBeenCalled());
    expect(banner()).toBeNull();
    next.resolve(list());
  } else expect(invites).not.toHaveBeenCalled();
  expect(await button('초대로만 가입')).toBeDisabled();
  expect(banner()).toBeNull();
});

it.each(['수락', '거절'])('두 화면에서 같은 초대에 답해도 처음 누른 %s만 한 번 보낸다', async (action) => {
  const { respond, invites } = openPage({ twice: true });
  const pending = Promise.withResolvers<Response>();
  respond.mockReturnValue(pending.promise);
  const regions = () => screen.getAllByRole('region', { name: '조직 초대' });
  await waitFor(() => expect(regions()).toHaveLength(2));
  const [first, second] = regions();

  invites.mockResolvedValue(list());
  fireEvent.click(within(first).getByRole('button', { name: action }));
  fireEvent.click(within(second).getByRole('button', { name: action === '수락' ? '거절' : '수락' }));

  await waitFor(() => expect(respond).toHaveBeenCalledTimes(1));
  expect(respond).toHaveBeenCalledWith(expect.stringMatching(action === '수락' ? /accept$/ : /decline$/));
  const answers = regions().flatMap((region) => within(region).getAllByRole('button'));
  expect(answers).toHaveLength(4);
  await waitFor(() =>
    expect(answers.every((answer) => answer.matches(':disabled, [aria-disabled="true"]'))).toBe(true),
  );
  for (const answer of answers) fireEvent.click(answer);
  await act(async () => pending.resolve(reply(200)));
  await waitFor(() => expect(screen.queryAllByRole('region', { name: '조직 초대' })).toHaveLength(0));
  expect(respond).toHaveBeenCalledTimes(1);
});

it.each(['빈 곳', '검색창', '다른 탭', '그대로'])('거절 응답 전 포커스가 %s일 때 스크롤을 유지한다', async (where) => {
  const { respond, invites } = openPage();
  const user = userEvent.setup();
  const pending = Promise.withResolvers<Response>();
  respond.mockReturnValue(pending.promise);
  const decline = await button('거절');
  invites.mockResolvedValue(list());
  await user.click(decline);
  await waitFor(() => expect(respond).toHaveBeenCalled());
  expect(decline).toHaveFocus();
  jest.spyOn(document, 'hasFocus').mockReturnValue(where !== '다른 탭');
  if (where === '다른 탭') fireEvent.blur(decline);
  if (where === '빈 곳') await user.click(document.body);
  if (where === '검색창') await user.click(screen.getByRole('textbox'));
  const focus = jest.spyOn(await button('팔로우'), 'focus');
  const scroll = jest.spyOn(Element.prototype, 'scrollIntoView');

  await act(async () => pending.resolve(reply(200)));

  await waitFor(() => expect(banner()).toBeNull());
  expect(await button('초대로만 가입')).toBeDisabled();
  if (where === '빈 곳' || where === '검색창') {
    expect(where === '빈 곳' ? document.body : screen.getByRole('textbox')).toHaveFocus();
    expect(focus).not.toHaveBeenCalled();
  } else {
    await waitFor(() => expect(screen.getByRole('button', { name: '팔로우' })).toHaveFocus());
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
  }
  expect(scroll).not.toHaveBeenCalled();
});

it.each(['재진입', '탭 복귀'])('%s 때 다른 사람이 취소한 초대를 다시 읽어 지운다', async (event) => {
  const { invites, view, mount } = openPage();
  expect(await button('수락')).toBeVisible();
  invites.mockClear().mockResolvedValue(list());
  if (event === '재진입') {
    view.unmount();
    mount();
  } else {
    focusManager.setFocused(false);
    expect(invites).not.toHaveBeenCalled();
    await act(async () => focusManager.setFocused(true));
  }
  await waitFor(() => expect(invites).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(banner()).toBeNull());
  expect(await button('초대로만 가입')).toBeDisabled();
});
