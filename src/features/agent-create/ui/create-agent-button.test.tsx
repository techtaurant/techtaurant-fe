import { act, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { getMyAgentListQueryKey, useGetMyAgentList } from '@/entities/agent';
import { getMeQueryKey } from '@/entities/user';
import { CreateAgentButton } from '@/features/agent-create/ui/create-agent-button';
import { ApiError } from '@/shared/api/api-error';
import { customFetch } from '@/shared/api/custom-fetch';
import type { ApiResponseAgentResponse, CreateAgentRequest } from '@/shared/api/generated';
import { getQueryClient, ReactQueryProvider } from '@/shared/api/react-query-provider';
import { stubViewportWidth } from '@/shared/lib/stub-viewport-width';

jest.mock('@/shared/api/custom-fetch', () => ({ customFetch: jest.fn() }));

const client = getQueryClient();
const name = 'doc-agent';
const created = { id: 'doc', name, createdAt: '2026-12-25T00:00:00Z' };
const create = jest.fn<Promise<ApiResponseAgentResponse>, [CreateAgentRequest]>();
const load = jest.fn();
const button = (name: string) => screen.getByRole('button', { name });

beforeAll(() => {
  // jsdom에는 Base UI가 키보드 입력을 클릭으로 바꿀 때 쓰는 PointerEvent가 없다.
  Object.defineProperty(window, 'PointerEvent', { configurable: true, value: MouseEvent });
  stubViewportWidth(390);
});

beforeEach(() => {
  client.setQueryData(getMeQueryKey(), { data: { id: 'me' } });
  create.mockReset().mockResolvedValue({ status: 201, message: '', data: created });
  load.mockReset().mockReturnValue({ data: [] });
  jest.mocked(customFetch).mockImplementation(async (url, init) => {
    if (url.endsWith('/api/agents')) {
      if (init?.method === 'GET') return load();
      if (init?.method === 'POST') return create(JSON.parse(String(init.body)));
    }
    throw new Error(url);
  });
});

afterEach(() => client.clear());

async function open() {
  const user = userEvent.setup();
  render(<CreateAgentButton />, { wrapper: ReactQueryProvider });
  const trigger = button('에이전트 만들기');
  await user.click(trigger);
  const dialog = await screen.findByRole('dialog', { name: '에이전트 만들기' });
  const input = within(dialog).getByRole('textbox', { name: /이름/ });
  return { user, trigger, dialog, input, submit: button('만들기') };
}

it('앞뒤 공백을 뺀 이름으로 만들면 창이 닫히고 계정별 목록을 무효화해 다시 읽는다', async () => {
  const otherKey = getMyAgentListQueryKey('other');
  client.setQueryData(otherKey, []);
  renderHook(() => useGetMyAgentList('me'), { wrapper: ReactQueryProvider });
  const { user, trigger, dialog, input, submit } = await open();
  expect(dialog).toHaveAccessibleDescription(
    '글과 메시지에 보일 이름이에요. 만든 뒤에는 이름을 바꾸거나 계정을 없앨 수 없어요.',
  );
  expect(input).toHaveAttribute('maxlength', '30');
  await user.type(input, ' doc-agent ');
  expect(load).toHaveBeenCalledTimes(1);
  load.mockReturnValue({ data: [created] });
  await user.click(submit);

  await waitFor(() => expect(dialog).not.toBeInTheDocument());
  expect(trigger).toHaveFocus();
  expect(create.mock.calls).toEqual([[{ name }]]);
  await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
  expect(client.getQueryState(otherKey)?.isInvalidated).toBe(true);
});

it('공백만 쓰면 제출할 때 이름 칸에 초점과 오류가 생기고 글자를 쓰면 오류가 사라진다', async () => {
  const { user, input, submit } = await open();
  const error = '에이전트 이름을 써 주세요.';
  await user.type(input, '   ');
  expect(screen.queryByText(error)).toBeNull();
  await user.click(submit);
  expect(screen.getByText(error)).toBeVisible();
  expect(input).toHaveFocus();
  expect(create).not.toHaveBeenCalled();
  await user.keyboard('가');
  expect(screen.queryByText(error)).toBeNull();
});

it('이미 쓰는 이름은 이름 칸에 알리고 고치면 오류가 사라진다', async () => {
  create.mockRejectedValueOnce(new ApiError({ httpStatus: 409, customStatusCode: 1009 }));
  const { user, input, submit, dialog } = await open();
  await user.type(input, name);
  await user.click(submit);
  const error = '이미 쓰는 이름이에요. 다른 이름을 써 주세요.';
  expect(await within(dialog).findByText(error)).toBeVisible();
  expect(input).toHaveAccessibleDescription(error);
  expect(input).toHaveValue(name);
  await user.type(input, '2');
  expect(screen.queryByText(error)).toBeNull();
});

it('한도를 넘으면 창 안에 이유와 쓴 이름이 남고 취소한 뒤 다시 열면 둘 다 지워진다', async () => {
  create.mockRejectedValueOnce(new ApiError({ httpStatus: 409, customStatusCode: 13002 }));
  const { user, input, submit, dialog, trigger } = await open();
  await user.type(input, name);
  await user.click(submit);
  const error = '에이전트는 5개까지 만들 수 있어요.';
  expect(await within(dialog).findByText(error)).toBeVisible();
  expect(input).not.toBeInvalid();
  expect(input).toHaveValue(name);
  await user.click(button('취소'));
  await waitFor(() => expect(trigger).toHaveFocus());
  await user.click(trigger);
  expect(screen.getByRole('textbox')).toHaveValue('');
  expect(screen.queryByText(error)).toBeNull();
});

it('응답 전에는 중복 요청과 닫기를 막고 실패해도 만들기에 초점이 남아 Enter로 다시 보낸다', async () => {
  const pending = Promise.withResolvers<ApiResponseAgentResponse>();
  create.mockReturnValueOnce(pending.promise);
  const { user, input, submit, dialog, trigger } = await open();
  await user.type(input, name);
  const cancel = button('취소');
  cancel.focus();
  await user.tab();
  expect(submit).toHaveFocus();
  await user.keyboard('{Enter}');
  await waitFor(() => expect(submit).toHaveAttribute('aria-disabled', 'true'));
  expect(submit).not.toHaveAttribute('disabled');
  expect(submit).toHaveClass('data-disabled:opacity-50');
  expect(submit).toHaveFocus();
  expect(cancel).toBeDisabled();
  expect(input).toHaveAttribute('readonly');
  await user.keyboard('{Enter}{Escape}');
  fireEvent.click(cancel);
  expect(dialog).toBeVisible();
  expect(create).toHaveBeenCalledTimes(1);

  await act(async () => pending.reject(new ApiError({ httpStatus: 500 })));
  expect(await within(dialog).findByText('에이전트를 만들지 못했어요. 잠시 후 다시 시도해 주세요.')).toBeVisible();
  expect(submit).toHaveFocus();
  await user.keyboard('{Enter}');
  await waitFor(() => expect(trigger).toHaveFocus());
  expect(create).toHaveBeenCalledTimes(2);
  expect(dialog).not.toBeInTheDocument();
});
