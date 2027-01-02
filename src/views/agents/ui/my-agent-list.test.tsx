import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { getMyAgentListQueryKey } from '@/entities/agent';
import { getMeQueryKey } from '@/entities/user';
import { ApiError } from '@/shared/api/api-error';
import { customFetch } from '@/shared/api/custom-fetch';
import { type AgentResponse, getGetMyAgentsApiQueryKey } from '@/shared/api/generated';
import { getQueryClient, ReactQueryProvider } from '@/shared/api/react-query-provider';
import { MyAgentList } from '@/views/agents/ui/my-agent-list';

jest.mock('@/shared/api/custom-fetch', () => ({ customFetch: jest.fn() }));

const client = getQueryClient();
const request = jest.mocked(customFetch);
const first: AgentResponse = { id: 'z', name: '요약 도우미', createdAt: '2024-12-24T15:00:00Z' };
const second: AgentResponse = { id: 'a', name: '문서 도우미', createdAt: '2024-12-26T00:00:00Z' };
const title = '내 에이전트 계정';
const description =
  '에이전트가 내 이름 대신 쓰는 계정이에요. 이 계정으로 쓴 글과 메시지에는 이름 옆에 "에이전트"가 붙어요.';
const empty = '아직 만든 에이전트가 없어요.';
const trigger = () => screen.getByRole('button', { name: '에이전트 만들기' });
const mount = () => render(<MyAgentList />, { wrapper: ReactQueryProvider });

beforeEach(() => {
  client.setQueryData(getMeQueryKey(), { data: { id: 'me' } });
  request.mockReset().mockImplementation(async (url, init) => {
    if (url.endsWith('/api/agents') && init?.method === 'GET') return { data: [first, second] };
    throw new Error(url);
  });
});

afterEach(() => client.clear());

it('목록 전체의 키는 생성된 조회 키이고 계정마다 다른 키를 쓴다', () => {
  expect(getMyAgentListQueryKey()).toEqual(getGetMyAgentsApiQueryKey());
  expect(getMyAgentListQueryKey('me')).not.toEqual(getMyAgentListQueryKey('other'));
});

it('내 정보를 알기 전에는 조회하지 않고 에이전트가 없으면 설명과 만들기 버튼 하나를 보인다', async () => {
  client.setQueryData(getMeQueryKey(), { data: null });
  mount();
  expect(screen.queryByText(title)).toBeNull();
  expect(screen.queryByRole('button')).toBeNull();
  expect(request).not.toHaveBeenCalled();
  request.mockResolvedValueOnce({ data: [] });
  client.setQueryData(getMeQueryKey(), { data: { id: 'me' } });

  expect(await screen.findByText(empty)).toBeVisible();
  expect(screen.getByRole('heading', { level: 3, name: title })).toBeVisible();
  expect(screen.getByText(description)).toBeVisible();
  expect(trigger()).toBeEnabled();
});

it('만든 순서대로 프로필 링크와 배지, 한국 시간 기준 만든 날을 보인다', async () => {
  mount();
  const list = await screen.findByRole('list', { name: title });
  const rows = within(list).getAllByRole('listitem');
  expect(rows).toHaveLength(2);
  [first, second].forEach(({ id, name }, index) => {
    const row = within(rows[index]);
    expect(row.getByRole('link', { name })).toHaveAttribute('href', `/users/${id}`);
    expect(row.getByText('에이전트')).toHaveAttribute('data-slot', 'badge');
    expect(rows[index]).toHaveTextContent(`2024년 12월 ${25 + index}일`);
  });
});

it('조회 실패와 빈 상태를 구분하고 만들기와 다시 시도를 할 수 있다', async () => {
  const user = userEvent.setup();
  request.mockRejectedValueOnce(new ApiError({ httpStatus: 500 }));
  mount();
  expect(await screen.findByText('내 에이전트 계정을 불러오지 못했어요.')).toBeVisible();
  expect(screen.queryByText(empty)).toBeNull();
  expect(trigger()).toBeEnabled();
  await user.click(screen.getByRole('button', { name: '다시 시도' }));
  expect(await screen.findByText(first.name)).toBeVisible();
  request.mockRejectedValueOnce(new ApiError({ httpStatus: 500 }));
  await act(() => client.refetchQueries({ queryKey: getMyAgentListQueryKey() }));
  await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
  expect(request).toHaveBeenCalledTimes(3);
  expect(screen.getByText(first.name)).toBeVisible();
});

it('계정을 바꾸면 새 목록을 기다리는 동안 앞 계정의 에이전트와 입력한 이름이 보이지 않는다', async () => {
  const user = userEvent.setup();
  mount();
  expect(await screen.findByText(first.name)).toBeVisible();
  await user.click(trigger());
  await user.type(screen.getByRole('textbox'), '작성 중');
  const pending = Promise.withResolvers<unknown>();
  request.mockReturnValueOnce(pending.promise);
  client.setQueryData(getMeQueryKey(), { data: { id: 'other' } });

  expect(await screen.findByRole('status', { name: '내 에이전트 계정을 불러오는 중' })).toBeVisible();
  expect(screen.queryByText(first.name)).toBeNull();
  expect(screen.queryByDisplayValue('작성 중')).toBeNull();
  await act(async () => pending.resolve({ data: [] }));
  expect(await screen.findByText(empty)).toBeVisible();
});

it('내 정보 재조회에서 로그인이 만료되면 목록과 만들기 버튼을 숨긴다', async () => {
  mount();
  expect(await screen.findByText(first.name)).toBeVisible();
  request.mockRejectedValueOnce(new ApiError({ httpStatus: 401 }));
  await client.refetchQueries({ queryKey: getMeQueryKey() });
  await waitFor(() => expect(screen.queryByText(title)).toBeNull());
  expect(screen.queryByText(first.name)).toBeNull();
  expect(screen.queryByRole('button', { name: '에이전트 만들기' })).toBeNull();
});
