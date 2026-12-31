import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { getMeQueryKey } from '@/entities/user';
import { ApiError } from '@/shared/api/api-error';
import { customFetch } from '@/shared/api/custom-fetch';
import type { AgentTokenResponse } from '@/shared/api/generated';
import { getQueryClient, ReactQueryProvider } from '@/shared/api/react-query-provider';
import { stubViewportWidth } from '@/shared/lib/stub-viewport-width';
import { toast, Toaster } from '@/shared/ui/toast';
import { AgentTokenList } from '@/views/agents/ui/agent-token-list';

jest.mock('@/shared/api/custom-fetch', () => ({ customFetch: jest.fn() }));

const me = { id: 'me', name: '김하나', handle: 'hana', isAgent: false };
const success = '토큰을 폐기했어요. 이 토큰으로 오는 요청은 이제 거절돼요';
const alreadyRevoked = '이미 폐기한 토큰이에요.';
const failure = '토큰을 폐기하지 못했어요. 잠시 후 다시 시도해 주세요.';
const title = '토큰을 폐기할까요?';
const load = jest.fn<Promise<AgentTokenResponse[]>, []>();
const revoke = jest.fn<Promise<void>, [string]>();

function createToken(id: string, name: string): AgentTokenResponse {
  return {
    id,
    name,
    account: me,
    scopes: ['READ'],
    isRoomRestricted: false,
    rooms: [],
    tokenPrefix: 'bz_live_8f2a',
    createdAt: '2026-11-20T00:00:00Z',
    expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
  };
}

const kept = createToken('summary', '요약 답글');
const target = createToken('laptop', '내 노트북');

beforeEach(() => {
  stubViewportWidth(390);
  getQueryClient().setQueryData(getMeQueryKey(), { data: me });
  load.mockReset().mockResolvedValue([kept, target]);
  revoke.mockReset().mockResolvedValue(undefined);
  jest
    .mocked(customFetch)
    .mockReset()
    .mockImplementation(async (url, init) => {
      const { pathname } = new URL(url);
      if (init?.method === 'GET' && pathname === '/api/agent-tokens') return { data: await load() };
      if (init?.method === 'DELETE') return revoke(pathname);
      throw new Error(`예상하지 못한 요청: ${init?.method} ${pathname}`);
    });
});

afterEach(() => {
  getQueryClient().clear();
  toast.dismiss();
});

function renderList() {
  return render(<AgentTokenList />, { wrapper: ReactQueryProvider });
}

async function openList() {
  const user = userEvent.setup();
  render(<Toaster />);
  const { unmount } = renderList();
  const row = await screen.findByRole('listitem', { name: target.name });
  const trigger = within(row).getByRole('button', { name: `${target.name} 토큰 폐기` });
  return { user, unmount, row, trigger };
}

async function openDialog() {
  const list = await openList();
  await list.user.click(list.trigger);
  const dialog = await screen.findByRole('alertdialog', { name: title });
  const cancel = within(dialog).getByRole('button', { name: '취소' });
  const confirm = within(dialog).getByRole('button', { name: '폐기' });
  return { ...list, dialog, cancel, confirm };
}

const expectClosed = () => waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());

async function expectUpdatedList() {
  await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(screen.queryByRole('listitem', { name: target.name })).toBeNull());
  expect(screen.getByRole('listitem', { name: kept.name })).toBeVisible();
}

it.each(['취소 버튼', 'Esc 키'])(
  '확인을 취소하면 요청 없이 토큰이 남고 누른 버튼으로 초점이 돌아온다 (%s)',
  async (action) => {
    const { user, dialog, trigger, cancel } = await openDialog();
    expect(trigger).toHaveTextContent('폐기');
    expect(dialog).toHaveAccessibleDescription(
      `${target.name} 토큰으로 연결한 에이전트는 바로 요청이 거절되고, 폐기한 토큰은 되돌릴 수 없어요.`,
    );
    await waitFor(() => expect(dialog).toContainElement(document.activeElement as HTMLElement));
    const overlay = document.querySelector('[data-slot="alert-dialog-overlay"]');
    if (!overlay) throw new Error('확인 창의 배경이 없습니다.');
    await user.click(overlay);
    expect(dialog).toBeVisible();
    expect(revoke).not.toHaveBeenCalled();

    if (action === '취소 버튼') await user.click(cancel);
    else await user.keyboard('{Escape}');

    await expectClosed();
    await waitFor(() => expect(trigger).toHaveFocus());
    expect(screen.getByRole('listitem', { name: target.name })).toBeVisible();
    expect(revoke).not.toHaveBeenCalled();
  },
);

it('폐기를 확인하면 선택한 토큰만 폐기하고 창을 닫은 뒤 새 목록과 성공 안내를 보인다', async () => {
  const { user, confirm } = await openDialog();
  expect(revoke).not.toHaveBeenCalled();
  load.mockResolvedValue([kept]);

  await user.click(confirm);

  expect(await screen.findByText(success)).toBeVisible();
  expect(revoke.mock.calls).toEqual([[`/api/agent-tokens/${target.id}`]]);
  await expectClosed();
  await expectUpdatedList();
});

it('폐기 응답 전에는 두 버튼이 비활성이고 다시 누르거나 Esc를 눌러도 요청은 하나이며 창과 행이 남는다', async () => {
  const pending = Promise.withResolvers<void>();
  revoke.mockReturnValue(pending.promise);
  const { user, confirm, cancel, dialog, row } = await openDialog();

  fireEvent.click(confirm);
  fireEvent.click(confirm);
  await waitFor(() => expect(confirm).toHaveAttribute('aria-disabled', 'true'));
  expect(confirm).not.toHaveAttribute('disabled');
  expect(cancel).toBeDisabled();
  confirm.focus();
  await user.keyboard('{Enter}');
  await user.keyboard('{Escape}');

  expect(dialog).toBeVisible();
  expect(row).toBeVisible();
  expect(screen.queryByText(success)).toBeNull();
  expect(load).toHaveBeenCalledTimes(1);
  expect(revoke).toHaveBeenCalledTimes(1);
  load.mockResolvedValue([kept]);
  await act(async () => pending.resolve());
  await expectClosed();
  await expectUpdatedList();
  expect(revoke).toHaveBeenCalledTimes(1);
});

const outcomes = [
  ['성공', success, undefined],
  ['이미 폐기', alreadyRevoked, new ApiError({ httpStatus: 404, customStatusCode: 13010 })],
  ['실패', failure, new ApiError({ httpStatus: 500 })],
] as const;

async function startRevoke() {
  const pending = Promise.withResolvers<void>();
  revoke.mockReturnValueOnce(pending.promise);
  const { user, confirm, unmount } = await openDialog();
  await user.click(confirm);
  await waitFor(() => expect(revoke).toHaveBeenCalledTimes(1));
  return { pending, unmount };
}

it.each(outcomes)('폐기 요청 중 화면을 떠나도 결과를 한 번 알린다 (%s)', async (_, message, error) => {
  const { pending, unmount } = await startRevoke();

  unmount();
  await act(async () => (error ? pending.reject(error) : pending.resolve()));

  const notices = await screen.findAllByText(message);
  expect(notices).toHaveLength(1);
  expect(notices[0]).toBeVisible();
});

it.each(outcomes)('폐기 응답 전에 계정이 바뀌면 이전 계정의 결과를 알리지 않는다 (%s)', async (_, _message, error) => {
  const { pending } = await startRevoke();
  load.mockResolvedValue([]);

  await act(async () => {
    getQueryClient().setQueryData(getMeQueryKey(), { data: { ...me, id: 'other' } });
    if (error) pending.reject(error);
    else pending.resolve();
  });

  await waitFor(() => expect(getQueryClient().isMutating()).toBe(0));
  expect(await screen.findByText('연결된 토큰이 없어요')).toBeVisible();
  expect(screen.queryByText(success)).toBeNull();
  expect(screen.queryByText(alreadyRevoked)).toBeNull();
  expect(screen.queryByText(failure)).toBeNull();
});

it('폐기에 실패하면 폐기 버튼에 초점이 남고 Enter로 다시 시도할 수 있다', async () => {
  revoke.mockRejectedValueOnce(new ApiError({ httpStatus: 500 }));
  const { user, confirm } = await openDialog();
  load.mockResolvedValue([kept]);

  confirm.focus();
  await user.keyboard('{Enter}');
  expect(await screen.findByText(failure)).toBeVisible();
  expect(confirm).toHaveFocus();
  await user.keyboard('{Enter}');

  expect(await screen.findByText(success)).toBeVisible();
  expect(revoke).toHaveBeenCalledTimes(2);
  await expectClosed();
  await expectUpdatedList();
});

it.each([
  ['서버 오류', new ApiError({ httpStatus: 500 })],
  ['연결 끊김', new TypeError('연결 실패')],
  ['이미 폐기한 경우와 다른 오류', new ApiError({ httpStatus: 404, customStatusCode: 9999 })],
] as const)('폐기 실패 시 창과 토큰을 유지하고 다시 시도할 수 있다 (%s)', async (_, error) => {
  revoke.mockRejectedValue(error);
  const { user, confirm, cancel, dialog, row } = await openDialog();

  await user.click(confirm);

  expect(await screen.findByText(failure)).toBeVisible();
  expect(dialog).toBeVisible();
  expect(row).toBeVisible();
  expect(confirm).toBeEnabled();
  expect(cancel).toBeEnabled();
  expect(screen.queryByText(success)).toBeNull();
  expect(screen.queryByText(alreadyRevoked)).toBeNull();
  expect(revoke).toHaveBeenCalledTimes(1);
});

it('다른 곳에서 이미 폐기한 토큰이면 그 사실을 알리고 창을 닫고 목록을 다시 읽는다', async () => {
  revoke.mockRejectedValue(new ApiError({ httpStatus: 404, customStatusCode: 13010 }));
  const { user, confirm } = await openDialog();
  load.mockResolvedValue([kept]);

  await user.click(confirm);

  expect(await screen.findByText(alreadyRevoked)).toBeVisible();
  expect(screen.queryByText(success)).toBeNull();
  expect(screen.queryByText(failure)).toBeNull();
  await expectClosed();
  await expectUpdatedList();
});

it('만료된 토큰도 키보드만으로 폐기할 수 있다', async () => {
  load.mockResolvedValue([{ ...target, expiresAt: new Date(Date.now() - 86_400_000).toISOString() }]);
  const { user, row, trigger } = await openList();
  expect(within(row).getByText('만료됨')).toBeVisible();
  load.mockResolvedValue([]);

  async function tabTo(button: HTMLElement) {
    const count = screen.getAllByRole('button').length + screen.queryAllByRole('link').length;
    for (let i = 0; i < count && document.activeElement !== button; i++) await user.tab();
    expect(button).toHaveFocus();
  }

  await tabTo(trigger);
  await user.keyboard('{Enter}');
  const dialog = await screen.findByRole('alertdialog', { name: title });
  await waitFor(() => expect(dialog).toContainElement(document.activeElement as HTMLElement));
  await tabTo(within(dialog).getByRole('button', { name: '폐기' }));
  await user.keyboard('{Enter}');

  await expectClosed();
  expect(await screen.findByText('연결된 토큰이 없어요')).toBeVisible();
  expect(revoke.mock.calls).toEqual([[`/api/agent-tokens/${target.id}`]]);
});

it.each(['창에 돌아와', '화면을 다시 열어'])(
  '%s 읽기 시작한 목록이 늦게 도착해도 폐기한 토큰이 돌아오지 않는다',
  async (action) => {
    const pending = Promise.withResolvers<void>();
    const previous = Promise.withResolvers<AgentTokenResponse[]>();
    revoke.mockReturnValue(pending.promise);
    const { user, confirm, unmount } = await openDialog();
    await user.click(confirm);
    await waitFor(() => expect(revoke).toHaveBeenCalledTimes(1));
    const latest = createToken('new', '새 노트북');
    load.mockReturnValueOnce(previous.promise).mockResolvedValue([kept, latest]);

    if (action === '화면을 다시 열어') {
      unmount();
      renderList();
    } else {
      fireEvent(window, new Event('visibilitychange'));
    }
    await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
    await act(async () => pending.resolve());
    await waitFor(() => expect(load).toHaveBeenCalledTimes(3));
    await expectClosed();
    expect(await screen.findByRole('listitem', { name: latest.name })).toBeVisible();
    expect(screen.queryByText(target.name)).toBeNull();

    await act(async () => previous.resolve([kept, target]));
    await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));

    expect(screen.queryByRole('listitem', { name: target.name })).toBeNull();
    expect(screen.getByRole('listitem', { name: latest.name })).toBeVisible();
    expect(screen.getByRole('listitem', { name: kept.name })).toBeVisible();
  },
);
