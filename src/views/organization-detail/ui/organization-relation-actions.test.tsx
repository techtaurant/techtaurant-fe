import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

import { useGetOrganization } from '@/entities/organization';
import { createOrganization } from '@/entities/organization/testing/create-organization';
import { mockJoinRequest, reply } from '@/features/organization-join-request/testing/mock-join-request';
import { stubViewportWidth } from '@/shared/lib/stub-viewport-width';
import { toast, Toaster } from '@/shared/ui/toast';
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
  });

  it('초대 전용이면 버튼을 비활성화하고 이유를 설명한다', () => {
    renderActions(createOrganization({ isAcceptingJoinRequests: false }));

    const inviteOnly = button('초대로만 가입');
    expect(inviteOnly).toBeDisabled();
    expect(inviteOnly).toHaveAccessibleDescription('초대받은 사람만 들어올 수 있는 조직이에요.');
  });

  it('멤버에게는 팔로우만 보인다', () => {
    renderActions(createOrganization({ viewerRole: 'MEMBER' }));

    expect(screen.getAllByRole('button')).toEqual([button('팔로우')]);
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
  });
});
