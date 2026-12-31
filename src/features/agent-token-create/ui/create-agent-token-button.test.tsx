import { inspect } from 'node:util';

import { act, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { useGetAgentTokenList } from '@/entities/agent-token';
import { getMeQueryKey } from '@/entities/user';
import { CreateAgentTokenButton } from '@/features/agent-token-create/ui/create-agent-token-button';
import { ApiError } from '@/shared/api/api-error';
import { customFetch } from '@/shared/api/custom-fetch';
import type { ApiResponseCreateAgentTokenResponse, CreateAgentTokenRequest } from '@/shared/api/generated';
import { getQueryClient, ReactQueryProvider } from '@/shared/api/react-query-provider';
import { stubViewportWidth } from '@/shared/lib/stub-viewport-width';
import { toast, Toaster } from '@/shared/ui/toast';

jest.mock('@/shared/api/custom-fetch', () => ({ customFetch: jest.fn() }));

const client = getQueryClient();
const me = { id: 'me' };
const name = '회사 노트북';
const secret = `bz_live_${'0123456789abcdef'.repeat(2)}`;
const created = { status: 201, message: '', data: { id: 'new', token: secret } };
const create = jest.fn<Promise<ApiResponseCreateAgentTokenResponse>, [CreateAgentTokenRequest]>();
const load = jest.fn();
const logs = jest.fn();

beforeAll(() => {
  // jsdom에는 Base UI 체크박스가 쓰는 PointerEvent와 Sonner 토스트가 쓰는 setPointerCapture가 없다.
  Object.defineProperty(window, 'PointerEvent', { configurable: true, value: MouseEvent });
  Object.defineProperty(Element.prototype, 'setPointerCapture', { configurable: true, value: () => {} });
});

beforeEach(() => {
  stubViewportWidth(390);
  client.setQueryData(getMeQueryKey(), { data: me });
  create.mockReset().mockResolvedValue(created);
  load.mockReset().mockReturnValue({ data: [] });
  logs.mockClear();
  for (const method of ['log', 'debug', 'info', 'warn', 'error', 'trace', 'dir', 'table'] as const) {
    jest.spyOn(console, method).mockImplementation(logs);
  }
  jest.mocked(customFetch).mockImplementation(async (url, init) => {
    if (new URL(url).pathname === '/api/agent-tokens') {
      if (init?.method === 'GET') return load();
      if (init?.method === 'POST') return create(JSON.parse(String(init.body)));
    }
    throw new Error('예상하지 못한 요청입니다.');
  });
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.mocked(customFetch).mockReset();
  client.clear();
  toast.dismiss();
  expect(inspect(logs.mock.calls, { depth: null })).not.toContain(secret);
});

const button = (name: string) => screen.getByRole('button', { name });
const trigger = () => button('새 토큰 만들기');
const submit = () => button('만들기');
const input = () => screen.getByRole('textbox', { name: '이름' });
const scopes = () => screen.getAllByRole('checkbox');
const mount = () => render(<CreateAgentTokenButton />, { wrapper: ReactQueryProvider });

async function open() {
  const user = userEvent.setup();
  const { unmount } = mount();
  await user.click(trigger());
  const dialog = await screen.findByRole('dialog', { name: '새 토큰 만들기' });
  return { user, dialog, unmount };
}

async function send() {
  const form = await open();
  await form.user.type(input(), name);
  await form.user.click(submit());
  await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
  return form;
}

async function expectCleared() {
  await waitFor(() => {
    expect(client.isMutating()).toBe(0);
    expect(document.body).not.toHaveTextContent(secret);
    const mutations = client.getMutationCache().getAll();
    expect(JSON.stringify(mutations.map(({ state }) => state))).not.toContain(secret);
  });
  expect(JSON.stringify(client.getQueriesData({}))).not.toContain(secret);
  expect(JSON.stringify([localStorage, sessionStorage, location.href])).not.toContain(secret);
}

it('새 토큰 만들기를 열면 이름은 비고 읽기와 초안 쓰기만 선택돼 있다', async () => {
  await open();
  expect(input()).toHaveValue('');
  expect(scopes().map((box) => box.getAttribute('aria-checked'))).toEqual(['true', 'true', 'false', 'false']);
});

it('공백뿐인 이름으로 만들면 이름에 초점이 가고 글자를 쓰면 오류가 사라진다', async () => {
  const { user } = await open();
  const error = '토큰 이름을 써 주세요. 어디에 넣은 토큰인지 나중에 알아볼 수 있어요.';
  await user.type(input(), '   ');
  expect(screen.queryByText(error)).toBeNull();
  await user.click(submit());
  expect(screen.getByText(error)).toBeVisible();
  expect(input()).toHaveFocus();
  await user.keyboard('가');
  expect(screen.queryByText(error)).toBeNull();
  expect(create).not.toHaveBeenCalled();
});

it('범위를 모두 끄고 만들면 읽기에 초점이 가고 범위를 고르면 오류가 사라진다', async () => {
  const { user } = await open();
  const error = '범위를 하나 이상 골라 주세요.';
  await user.type(input(), name);
  await user.click(scopes()[0]);
  await user.click(scopes()[1]);
  expect(screen.queryByText(error)).toBeNull();
  await user.click(submit());
  expect(screen.getByText(error)).toBeVisible();
  expect(scopes()[0]).toHaveFocus();
  await user.click(scopes()[2]);
  expect(screen.queryByText(error)).toBeNull();
  expect(create).not.toHaveBeenCalled();
});

it('바로 발행을 고르면 경고가 보이고 끄면 사라진다', async () => {
  const { user } = await open();
  const warning = '바로 발행은 권장하지 않아요';
  await user.click(scopes()[3]);
  expect(screen.getByText(warning)).toBeVisible();
  await user.click(scopes()[3]);
  expect(screen.queryByText(warning)).toBeNull();
});

it('내 계정에 기본 범위로 90일 토큰을 만들면 복사에 초점이 가고 목록을 다시 읽는다', async () => {
  renderHook(() => useGetAgentTokenList(me.id), { wrapper: ReactQueryProvider });
  await send();
  expect(create).toHaveBeenCalledWith({ name, accountUserId: me.id, scopes: ['READ', 'DRAFT'], expiryDays: 90 });
  expect(await screen.findByText(secret)).toBeVisible();
  expect(button('토큰 원문 복사')).toHaveFocus();
  await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
});

it('원문을 닫으면 캐시에서도 사라지고 다시 열면 빈 입력 칸이 보인다', async () => {
  const { user } = await send();
  expect(await screen.findByText(secret)).toBeVisible();
  await user.click(button('닫기'));
  await expectCleared();
  await user.click(trigger());
  expect(input()).toHaveValue('');
  await expectCleared();
});

it('창 바깥과 복사 실패 안내를 눌러도 창이 열려 있고 원문을 볼 수 있다', async () => {
  render(<Toaster />);
  const { user } = await send();
  const dialog = await screen.findByRole('dialog', { name: '토큰을 만들었어요' });
  const overlay = document.querySelector('[data-slot="dialog-overlay"]');
  if (!overlay) throw new Error('창 배경이 없습니다.');
  await user.click(overlay);
  expect(within(dialog).getByText(secret)).toBeVisible();
  jest.spyOn(navigator.clipboard, 'writeText').mockRejectedValueOnce(new Error(secret));
  await user.click(button('토큰 원문 복사'));
  const notice = await screen.findByText('토큰을 복사하지 못했어요. 값을 길게 눌러 직접 복사해 주세요');
  expect(notice).toBeVisible();
  await user.click(notice);
  expect(within(dialog).getByText(secret)).toBeVisible();
});

it('응답 전에 Esc와 만들기를 다시 눌러도 창이 열려 있고 요청은 한 번만 보낸다', async () => {
  const pending = Promise.withResolvers<typeof created>();
  create.mockReturnValueOnce(pending.promise);
  const { user, dialog } = await send();
  await user.keyboard('{Escape}');
  await user.click(button('취소'));
  fireEvent.click(submit());
  expect(dialog).toBeVisible();
  expect(create).toHaveBeenCalledTimes(1);
  await act(async () => pending.resolve(created));
  expect(await screen.findByText(secret)).toBeVisible();
  expect(create).toHaveBeenCalledTimes(1);
});

it('만들기 응답을 기다리는 동안 중복 요청을 막고 실패해도 초점이 남아 Enter로 다시 시도할 수 있다', async () => {
  const pending = Promise.withResolvers<typeof created>();
  create.mockReturnValueOnce(pending.promise);
  const { user } = await open();
  await user.type(input(), name);
  const confirm = submit();
  button('취소').focus();
  await user.tab();
  expect(confirm).toHaveFocus();

  await user.keyboard('{Enter}');
  await waitFor(() => expect(confirm).toHaveAttribute('aria-disabled', 'true'));
  expect(confirm).not.toHaveAttribute('disabled');
  expect(confirm).toHaveFocus();
  await user.keyboard('{Enter}');
  expect(create).toHaveBeenCalledTimes(1);

  await act(async () => pending.reject(new ApiError({ httpStatus: 500 })));
  expect(await screen.findByText('토큰을 만들지 못했어요. 잠시 후 다시 시도해 주세요.')).toBeVisible();
  expect(confirm).toHaveFocus();
  await user.keyboard('{Enter}');
  expect(await screen.findByText(secret)).toBeVisible();
  expect(create).toHaveBeenCalledTimes(2);
});

it('토큰 한도를 넘으면 창 안에 이유를 알리고 이름과 변경한 범위를 유지한다', async () => {
  create.mockRejectedValueOnce(new ApiError({ httpStatus: 409, customStatusCode: 13011 }));
  const { user, dialog } = await open();
  await user.type(input(), name);
  await user.click(scopes()[2]);
  await user.click(submit());
  expect(await within(dialog).findByRole('alert')).toHaveTextContent(
    '토큰은 20개까지 만들 수 있어요. 쓰지 않는 토큰을 폐기하고 다시 만들어 주세요.',
  );
  expect(input()).toHaveValue(name);
  expect(scopes()[2]).toBeChecked();
});

it.each(['계정 전환', '로그아웃', '로그인 만료'])('%s 뒤 이전 원문이 화면과 캐시에 남지 않는다', async (event) => {
  await send();
  expect(await screen.findByText(secret)).toBeVisible();
  if (event === '로그인 만료') {
    jest.mocked(customFetch).mockRejectedValueOnce(new ApiError({ httpStatus: 401 }));
    await client.refetchQueries({ queryKey: getMeQueryKey() });
  } else {
    client.setQueryData(getMeQueryKey(), { data: event === '로그아웃' ? null : { id: 'other' } });
  }
  await expectCleared();
});

it('응답 전에 화면을 떠났다가 돌아오면 늦게 만든 토큰의 원문은 남지 않고 목록은 다시 읽는다', async () => {
  const pending = Promise.withResolvers<typeof created>();
  create.mockReturnValueOnce(pending.promise);
  const { unmount } = await send();
  unmount();
  mount();
  renderHook(() => useGetAgentTokenList(me.id), { wrapper: ReactQueryProvider });
  await waitFor(() => expect(load).toHaveBeenCalledTimes(1));
  await act(async () => pending.resolve(created));
  await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
  await expectCleared();
});
