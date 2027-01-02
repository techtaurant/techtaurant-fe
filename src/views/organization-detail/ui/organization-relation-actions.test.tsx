import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { useGetOrganization } from '@/entities/organization';
import { createOrganization } from '@/entities/organization/testing/create-organization';
import { mockJoinRequest, reply } from '@/features/organization-join-request/testing/mock-join-request';
import { stubViewportWidth } from '@/shared/lib/stub-viewport-width';
import { toast, Toaster } from '@/shared/ui/toast';
import {
  admin,
  lastAdmin,
  listReply,
  member,
  mockOrganizationMembership,
} from '@/views/organization-detail/testing/mock-organization-membership';
import { OrganizationRelationActions } from '@/views/organization-detail/ui/organization-relation-actions';

const originalFetch = global.fetch;
const open = createOrganization();
const pending = createOrganization({
  viewerJoinRequestStatus: 'PENDING',
  viewerJoinRequestedAt: '2026-12-24T05:20:00Z',
});
const button = (name: string) => screen.getByRole('button', { name });

function OrganizationPage() {
  const { data } = useGetOrganization(open.id);
  return data && <OrganizationRelationActions organization={data} />;
}

function renderActions(organization = pending) {
  const api = mockJoinRequest(organization);
  const page = (isOpen: boolean) => (
    <QueryClientProvider client={api.client}>
      {isOpen && <OrganizationPage />}
      <Toaster />
    </QueryClientProvider>
  );
  const { rerender } = render(page(true));
  return { ...api, leave: () => rerender(page(false)), returnToPage: () => rerender(page(true)) };
}

describe('조직 관계 행동 줄', () => {
  beforeEach(() => stubViewportWidth(390));

  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
    toast.dismiss();
    global.fetch = originalFetch;
  });

  it('오늘 요청한 한국 시각을 취소 버튼의 설명으로 읽는다', () => {
    jest.useFakeTimers({ now: new Date('2026-12-24T06:00:00Z') });
    renderActions();

    expect(button('가입 요청 취소')).toHaveAccessibleDescription(
      '14:20에 가입을 요청했어요. 관리자가 승인하면 알려 드려요.',
    );
  });

  it('취소가 500으로 실패하면 오류를 알리고 다시 취소할 수 있다', async () => {
    const { cancel } = renderActions();
    cancel.mockResolvedValueOnce(reply(500, 998));

    fireEvent.click(button('가입 요청 취소'));

    expect(await screen.findByText('가입 요청을 취소하지 못했어요. 잠시 후 다시 시도해 주세요.')).toBeVisible();
    expect(button('가입 요청 취소')).toBeVisible();
    fireEvent.click(button('가입 요청 취소'));
    await waitFor(() => expect(cancel).toHaveBeenCalledTimes(2));
  });

  it.each([
    ['가입 요청을 취소하고 성공을 알린다', reply(204), '가입 요청을 취소했어요'],
    ['이미 처리된 요청이면 알려 주고 조직을 다시 읽는다', reply(404, 9013), '이미 처리된 요청이에요'],
  ] as const)('%s', async (_, response, message) => {
    const { cancel, read } = renderActions();
    cancel.mockResolvedValue(response);
    read.mockResolvedValue(reply(200, 200, open));

    fireEvent.click(button('가입 요청 취소'));

    expect(await screen.findByText(message)).toBeVisible();
    expect(cancel).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(read).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByRole('button', { name: '가입 요청 취소' })).not.toBeInTheDocument());
    expect(button('팔로우')).toBeVisible();
    expect(await screen.findByRole('button', { name: '가입 요청' })).toBeVisible();
  });

  it('초대 전용이면 버튼을 비활성화하고 이유를 설명한다', () => {
    renderActions(createOrganization({ isAcceptingJoinRequests: false }));

    const inviteOnly = button('초대로만 가입');
    expect(inviteOnly).toBeDisabled();
    expect(inviteOnly).toHaveAccessibleDescription('초대받은 사람만 들어올 수 있는 조직이에요.');
  });

  it.each([
    ['가입 요청을 받는 조직', open],
    ['초대 전용 조직', createOrganization({ isAcceptingJoinRequests: false })],
    ['가입 요청 중인 조직', pending],
  ] as const)('%s에서 초대를 받으면 팔로우만 보인다', (_, organization) => {
    const { client } = mockJoinRequest(organization);
    render(
      <QueryClientProvider client={client}>
        <OrganizationRelationActions organization={organization} hasInvite />
      </QueryClientProvider>,
    );

    expect(screen.getAllByRole('button')).toEqual([button('팔로우')]);
  });

  function renderMemberActions(organization = admin, response?: Promise<Response>) {
    const { client, members } = mockOrganizationMembership(organization);
    if (response) members.mockReturnValue(response);
    render(
      <QueryClientProvider client={client}>
        <OrganizationPage />
      </QueryClientProvider>,
    );
    return members;
  }

  it('마지막 관리자는 나갈 수 없고 버튼 아래와 버튼 설명에서 이유를 읽는다', async () => {
    const reason = '마지막 관리자라 조직을 나갈 수 없어요. 다른 멤버가 관리자가 된 뒤에 나갈 수 있어요.';
    renderMemberActions(admin, Promise.resolve(listReply(lastAdmin)));

    expect(await screen.findByText(reason)).toBeVisible();
    expect(button('나가기')).toBeDisabled();
    expect(button('나가기')).toHaveAccessibleDescription(reason);
  });

  it('일반 멤버는 목록을 읽지 않고 나가기와 팔로우를 차례로 쓸 수 있다', async () => {
    const members = renderMemberActions(member);

    expect(screen.getAllByRole('button')).toEqual([button('나가기'), button('팔로우')]);
    expect(button('나가기')).toBeEnabled();
    await userEvent.setup().click(button('나가기'));
    expect(await screen.findByRole('alertdialog')).toBeVisible();
    expect(members).not.toHaveBeenCalled();
  });

  it('관리자는 멤버를 읽는 중에는 나갈 수 없고 조회에 실패하면 나가기를 시도할 수 있다', async () => {
    const response = Promise.withResolvers<Response>();
    const members = renderMemberActions(admin, response.promise);
    await waitFor(() => expect(members).toHaveBeenCalled());
    expect(button('나가기')).toBeDisabled();

    await act(async () => response.resolve(reply(500, 998)));

    await waitFor(() => expect(button('나가기')).toBeEnabled());
  });

  it('취소 응답 전에 떠나도 돌아오면 조직을 다시 읽고 대기 상태가 해제된다', async () => {
    const { cancel, read, leave, returnToPage, client } = renderActions();
    const response = Promise.withResolvers<Response>();
    cancel.mockReturnValue(response.promise);

    fireEvent.click(button('가입 요청 취소'));
    await waitFor(() => expect(cancel).toHaveBeenCalledTimes(1));
    leave();
    read.mockClear().mockResolvedValue(reply(200, 200, open));
    await act(async () => response.resolve(reply(204)));
    await waitFor(() => expect(client.isMutating()).toBe(0));
    returnToPage();

    await waitFor(() => expect(read).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByRole('button', { name: '가입 요청 취소' })).not.toBeInTheDocument());
    expect(button('팔로우')).toBeVisible();
    expect(await screen.findByRole('button', { name: '가입 요청' })).toBeVisible();
  });

  it.each([
    ['가입 요청', open],
    ['팔로우', createOrganization({ isAcceptingJoinRequests: false })],
  ] as const)('키보드로 취소하면 새 상태에서 쓸 수 있는 %s 버튼으로 포커스가 간다', async (target, next) => {
    const user = userEvent.setup();
    const { read } = renderActions();
    read.mockResolvedValue(reply(200, 200, next));

    await user.tab();
    expect(button('가입 요청 취소')).toHaveFocus();
    await user.keyboard('{Enter}');

    await waitFor(() => expect(screen.queryByRole('button', { name: '가입 요청 취소' })).not.toBeInTheDocument());
    if (!next.isAcceptingJoinRequests) expect(button('초대로만 가입')).toBeDisabled();
    await waitFor(() => expect(button(target)).toHaveFocus());
  });

  it('키보드로 가입 요청을 보내면 가입 요청 취소 버튼으로 포커스가 간다', async () => {
    const user = userEvent.setup();
    const { send, read } = renderActions(open);
    read.mockResolvedValue(reply(200, 200, pending));

    await user.tab();
    await user.keyboard('{Enter}');
    await waitFor(() => expect(screen.getByRole('textbox')).toHaveFocus());
    await user.keyboard('{Tab}{Tab}{Enter}');

    await waitFor(() => expect(button('가입 요청 취소')).toHaveFocus());
    expect(send).toHaveBeenCalledTimes(1);
  });

  describe.each(['가입 요청', '가입 요청 취소'])('%s 응답 전에', (action) => {
    const joining = action === '가입 요청';
    async function startAction() {
      const user = userEvent.setup();
      const { cancel, read } = renderActions(joining ? open : pending);
      const response = Promise.withResolvers<Response>();
      read.mockResolvedValue(reply(200, 200, open));
      const delayed = (joining ? read : cancel).mockReturnValue(response.promise);
      await user.click(button(action));
      if (joining) await user.click(await screen.findByRole('button', { name: '요청 보내기' }));
      await waitFor(() => expect(delayed).toHaveBeenCalled());
      await waitFor(() => expect(button(action)).toHaveFocus());
      const finish = () => act(async () => response.resolve(joining ? reply(200, 200, pending) : reply(204)));
      return { user, finish };
    }

    it('다른 탭으로 이동해도 다음 버튼에 포커스가 간다', async () => {
      const { finish } = await startAction();
      jest.spyOn(document, 'hasFocus').mockReturnValue(false);
      fireEvent.blur(button(action));
      await finish();
      await waitFor(() => expect(button(joining ? '가입 요청 취소' : '가입 요청')).toHaveFocus());
    });

    it('빈 곳을 누르면 포커스와 스크롤을 옮기지 않는다', async () => {
      const { user, finish } = await startAction();
      jest.spyOn(document, 'hasFocus').mockReturnValue(true);
      await user.click(document.body);
      expect(document.body).toHaveFocus();

      const scroll = jest.spyOn(Element.prototype, 'scrollIntoView');
      await finish();
      expect(await screen.findByRole('button', { name: joining ? '가입 요청 취소' : '가입 요청' })).toBeVisible();
      expect(scroll).not.toHaveBeenCalled();
      expect(document.body).toHaveFocus();
    });
  });

  it('취소 응답 전에 팔로우로 옮긴 포커스를 새 가입 요청 버튼이 빼앗지 않는다', async () => {
    const user = userEvent.setup();
    const { cancel, read } = renderActions();
    const response = Promise.withResolvers<Response>();
    cancel.mockReturnValue(response.promise);
    read.mockResolvedValue(reply(200, 200, open));

    await user.tab();
    expect(button('가입 요청 취소')).toHaveFocus();
    await user.keyboard('{Enter}');
    await waitFor(() => expect(cancel).toHaveBeenCalledTimes(1));
    await user.tab();
    expect(button('팔로우')).toHaveFocus();
    await act(async () => response.resolve(reply(204)));

    await waitFor(() => expect(screen.queryByRole('button', { name: '가입 요청 취소' })).not.toBeInTheDocument());
    expect(button('팔로우')).toHaveFocus();
    expect(await screen.findByRole('button', { name: '가입 요청' })).toBeVisible();
    expect(button('팔로우')).toHaveFocus();
  });

  it('가입 요청 응답 전에 떠나도 돌아오면 조직을 다시 읽고 취소 버튼을 보인다', async () => {
    const { send, read, leave, returnToPage, client } = renderActions(open);
    const response = Promise.withResolvers<Response>();
    send.mockReturnValue(response.promise);

    fireEvent.click(button('가입 요청'));
    fireEvent.click(await screen.findByRole('button', { name: '요청 보내기' }));
    await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
    leave();
    read.mockClear().mockResolvedValue(reply(200, 200, pending));
    await act(async () => response.resolve(reply(201)));
    await waitFor(() => expect(client.isMutating()).toBe(0));
    returnToPage();

    expect(await screen.findByRole('button', { name: '가입 요청 취소' })).toBeVisible();
    expect(read).toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: '가입 요청' })).not.toBeInTheDocument();
  });
});
