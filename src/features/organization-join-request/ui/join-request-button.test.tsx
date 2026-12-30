import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { useGetOrganization } from '@/entities/organization';
import { createOrganization } from '@/entities/organization/testing/create-organization';
import { getMeQueryKey, startGoogleLogin } from '@/entities/user';
import { mockJoinRequest, reply } from '@/features/organization-join-request/testing/mock-join-request';
import { JoinRequestButton } from '@/features/organization-join-request/ui/join-request-button';
import { ApiError } from '@/shared/api/api-error';
import { stubViewportWidth } from '@/shared/lib/stub-viewport-width';
import { toast, Toaster } from '@/shared/ui/toast';

jest.mock('@/entities/user/lib/start-google-login', () => ({ startGoogleLogin: jest.fn() }));

const originalFetch = global.fetch;
const organization = createOrganization();
const message = '함께 글을 쓰고 싶어요';

function OrganizationPage() {
  const { data } = useGetOrganization(organization.id);
  return data && <JoinRequestButton organizationId={data.id} organizationName={data.name} />;
}

const renderJoin = (loggedIn = true) => {
  const api = mockJoinRequest(organization, loggedIn);
  render(
    <QueryClientProvider client={api.client}>
      <OrganizationPage />
      <Toaster />
    </QueryClientProvider>,
  );
  return api;
};

const clickJoin = () => {
  const api = renderJoin();
  fireEvent.click(screen.getByRole('button', { name: '가입 요청' }));
  return api;
};

const writeMessage = async (text: string) => {
  const dialog = within(await screen.findByRole('dialog'));
  const input = dialog.getByRole('textbox', { name: '관리자에게 남길 말 (선택)' });
  fireEvent.change(input, { target: { value: text } });
  return dialog.getByRole('button', { name: '요청 보내기' });
};

describe('조직 가입 요청 창', () => {
  beforeEach(() => {
    stubViewportWidth(390);
    jest.mocked(startGoogleLogin).mockClear();
  });

  afterEach(() => {
    toast.dismiss();
    global.fetch = originalFetch;
  });

  it.each([message, '', '   '])('남길 말 "%s"로 요청하고 창을 닫아 성공을 알린다', async (text) => {
    const { send } = clickJoin();
    const submit = await writeMessage(text);
    expect(send).not.toHaveBeenCalled();

    fireEvent.click(submit);

    expect(await screen.findByText('가입을 요청했어요. 관리자가 승인하면 알려 드려요')).toBeVisible();
    expect(send.mock.calls).toEqual([[text.trim() ? { message: text } : {}]]);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('201자를 쓰면 보낼 수 없고 제한을 알린다', async () => {
    clickJoin();

    const submit = await writeMessage('가'.repeat(199) + '🙂');

    expect(submit).toBeDisabled();
    expect(screen.getByText('200자까지 쓸 수 있어요.')).toBeVisible();
  });

  it.each([
    [409, 9010],
    [409, 9012],
    [403, 9011],
  ])('가입 조건이 바뀌면 창을 닫고 조직을 다시 읽는다 (%i/%i)', async (status, code) => {
    const { send, read } = clickJoin();
    send.mockResolvedValue(reply(status, code));
    const submit = await writeMessage(message);
    read.mockClear();

    fireEvent.click(submit);

    await waitFor(() => expect(read).toHaveBeenCalled());
    expect(send).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('서버 오류를 알리고 창과 쓴 말을 그대로 둔다', async () => {
    const { send } = clickJoin();
    send.mockResolvedValue(reply(500, 998));

    fireEvent.click(await writeMessage(message));

    expect(await screen.findByText('가입을 요청하지 못했어요. 잠시 후 다시 시도해 주세요.')).toBeVisible();
    expect(screen.getByRole('dialog')).toBeVisible();
    expect(screen.getByRole('textbox')).toHaveValue(message);
  });

  it.each(['비로그인', '내 정보 재조회 401'])('%s이면 창을 열지 않고 로그인을 시작한다', async (state) => {
    const { client, send } = renderJoin(state !== '비로그인');
    if (state === '내 정보 재조회 401') {
      await act(() =>
        client.prefetchQuery({
          queryKey: getMeQueryKey(),
          staleTime: 0,
          queryFn: () => Promise.reject(new ApiError({ httpStatus: 401 })),
        }),
      );
      expect(client.getQueryData(getMeQueryKey())).toEqual({ data: { id: 'me' } });
    }
    await userEvent.click(screen.getByRole('button', { name: '가입 요청' }));

    await waitFor(() => expect(startGoogleLogin).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(send).not.toHaveBeenCalled();
  });
});
