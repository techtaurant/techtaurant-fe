import { act, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { getAgentTokenListQueryKey } from '@/entities/agent-token';
import { getMeQueryKey } from '@/entities/user';
import { LoginRequired } from '@/features/auth';
import { useUpdateMyProfile } from '@/features/profile-edit/model/use-update-my-profile';
import { ApiError } from '@/shared/api/api-error';
import { customFetch } from '@/shared/api/custom-fetch';
import type { AgentTokenResponse } from '@/shared/api/generated';
import { getQueryClient, ReactQueryProvider } from '@/shared/api/react-query-provider';
import { AgentTokenList } from '@/views/agents/ui/agent-token-list';

jest.mock('@/shared/api/custom-fetch', () => ({ customFetch: jest.fn() }));

const client = getQueryClient();
const load = jest.fn<Promise<AgentTokenResponse[]>, []>();
const me = { id: 'me', name: '김하나', handle: 'hana', isAgent: false };
const day = 86_400_000;
const mine: AgentTokenResponse = {
  id: 'personal',
  name: '내 노트북',
  account: me,
  scopes: ['READ'],
  tokenPrefix: 'bz_live_8f2a',
  isRoomRestricted: false,
  rooms: [],
  createdAt: '2026-11-20T00:00:00Z',
  expiresAt: new Date(Date.now() + day).toISOString(),
};
const agent: AgentTokenResponse = {
  ...mine,
  id: 'agent',
  name: '요약 답글',
  tokenPrefix: 'bz_live_c41e',
  account: { id: 'bot', name: '문서 도우미', handle: 'docs', isAgent: true },
  isRoomRestricted: true,
  rooms: [
    { id: 'pg', name: 'PostgreSQL' },
    { id: 'perf', name: '성능' },
  ],
};
const empty = '연결된 토큰이 없어요';
const failure = '토큰 목록을 불러오지 못했어요.';

beforeEach(() => {
  client.setQueryData(getMeQueryKey(), { data: me });
  load.mockReset();
  jest
    .mocked(customFetch)
    .mockReset()
    .mockImplementation(async (url) => {
      if (url.endsWith('/api/agent-tokens')) return { data: await load() };
      throw new Error(url);
    });
});

afterEach(() => client.clear());

function openList(tokens: AgentTokenResponse[] = [mine]) {
  load.mockResolvedValue(tokens);
  return renderList();
}

function renderList() {
  return render(
    <LoginRequired>
      <AgentTokenList />
    </LoginRequired>,
    { wrapper: ReactQueryProvider },
  );
}

const row = (name: string) => screen.findByRole('listitem', { name });
const detail = (item: HTMLElement, term: string) =>
  within(item).getByText(term, { selector: 'dt' }).nextElementSibling as HTMLElement;

it('서버 순서대로 토큰을 보이고 계정마다 프로필 링크와 내 계정 안내 또는 에이전트 배지를 붙인다', async () => {
  openList([agent, mine]);

  const personal = within(detail(await row(mine.name), '계정'));
  const bot = within(detail(await row(agent.name), '계정'));
  expect(screen.getAllByRole('listitem').map((item) => item.getAttribute('aria-label'))).toEqual([
    agent.name,
    mine.name,
  ]);
  expect(personal.getByRole('link', { name: me.name })).toHaveAttribute('href', '/users/me');
  expect(personal.getByText('내 계정으로 쓰는 에이전트')).toBeVisible();
  expect(personal.queryByText('에이전트')).toBeNull();
  expect(bot.getByRole('link', { name: agent.account.name })).toHaveAttribute('href', '/users/bot');
  expect(bot.getByText('에이전트')).toHaveAttribute('data-slot', 'badge');
});

it('제한이 없으면 모든 방, 제한이 있으면 방 링크를 보이고 지정한 방이 모두 사라져도 제한을 유지한다', async () => {
  const removed = { ...agent, id: 'removed', name: '사라진 방', rooms: [] };
  openList([mine, agent, removed]);

  expect(detail(await row(mine.name), '쓸 수 있는 방')).toHaveTextContent(/^모든 방$/);
  const links = within(detail(await row(agent.name), '쓸 수 있는 방')).getAllByRole('link');
  expect(links.map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
    ['#PostgreSQL', '/rooms/pg'],
    ['#성능', '/rooms/perf'],
  ]);
  expect(detail(await row(removed.name), '쓸 수 있는 방')).toHaveTextContent(/^쓸 수 있는 방 없음$/);
});

it('어제 만료된 미사용 토큰에는 아직 없음과 만료됨을 보이고 내일 만료될 토큰에는 배지가 없다', async () => {
  openList([{ ...agent, expiresAt: new Date(Date.now() - day).toISOString() }, mine]);

  const expired = await row(agent.name);
  expect(detail(expired, '마지막 사용')).toHaveTextContent(/^아직 없음$/);
  const badge = within(expired).getByText('만료됨');
  expect(badge).toHaveAttribute('data-slot', 'badge');
  expect(badge).toHaveAttribute('data-variant', 'outline');
  expect(within(await row(mine.name)).queryByText('만료됨')).toBeNull();
});

it('토큰이 하나도 없으면 연결된 토큰이 없다고 안내한다', async () => {
  openList([]);

  expect(await screen.findByText(empty)).toBeVisible();
  expect(screen.queryByText(failure)).toBeNull();
});

it('빈 카드에서 첫 토큰을 만들면 목록을 다시 읽은 뒤에도 창을 닫을 때까지 원문이 보인다', async () => {
  const user = userEvent.setup();
  const secret = 'bz_live_fake_first_token';
  openList([]);
  await user.click(await screen.findByRole('button', { name: '새 토큰 만들기' }));
  await user.type(screen.getByRole('textbox', { name: '이름' }), mine.name);
  jest.mocked(customFetch).mockResolvedValueOnce({ data: { id: mine.id, token: secret } });
  load.mockResolvedValue([mine]);
  await user.click(screen.getByRole('button', { name: '만들기' }));

  await waitFor(() => expect(client.getQueryData(getAgentTokenListQueryKey(me.id))).toEqual([mine]));
  await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
  expect(screen.getByText(secret)).toBeVisible();
  expect(screen.getByRole('button', { name: '토큰 원문 복사' })).toBeVisible();

  await user.click(screen.getByRole('button', { name: '닫기' }));
  expect(await row(mine.name)).toBeVisible();
  expect(screen.queryByText(secret)).toBeNull();
});

it('첫 조회에 실패하면 빈 상태 대신 실패를 알리고 다시 시도를 누르면 토큰을 다시 읽는다', async () => {
  load.mockRejectedValueOnce(new ApiError({ httpStatus: 500 }));
  openList();
  expect(await screen.findByText(failure)).toBeVisible();
  expect(screen.queryByText(empty)).toBeNull();

  fireEvent.click(screen.getByRole('button', { name: '다시 시도' }));

  expect(await row(mine.name)).toBeVisible();
  expect(load).toHaveBeenCalledTimes(2);
  expect(screen.queryByText(failure)).toBeNull();
});

it.each([
  ['내 정보', '/api/users/me'],
  ['토큰 목록', '/api/agent-tokens'],
])('%s 조회를 키보드로 다시 시도하면 중복 요청을 막고 또 실패해도 버튼에 초점이 남는다', async (target, endpoint) => {
  const user = userEvent.setup();
  const error = new ApiError({ httpStatus: 500 });
  const pending = Promise.withResolvers<unknown>();
  const request = jest.mocked(customFetch).mockRejectedValueOnce(error).mockReturnValueOnce(pending.promise);
  if (target === '내 정보') client.removeQueries({ queryKey: getMeQueryKey() });
  render(<AgentTokenList />, { wrapper: ReactQueryProvider });
  const button = await screen.findByRole('button', { name: '다시 시도' });
  await user.tab();
  expect(button).toHaveFocus();

  await user.keyboard('{Enter}');

  await waitFor(() => {
    expect(button).toHaveFocus();
    expect(button).toHaveAttribute('aria-disabled', 'true');
  });
  expect(button).toBeVisible();
  await user.keyboard('{Enter}');
  expect(request.mock.calls.map(([url]) => new URL(url).pathname)).toEqual([endpoint, endpoint]);

  pending.reject(error);
  await waitFor(() => expect(button).not.toHaveAttribute('aria-disabled', 'true'));
  expect(screen.getByText(failure)).toBeVisible();
  expect(button).toBeEnabled();
  expect(button).toHaveFocus();
  expect(request).toHaveBeenCalledTimes(2);
});

it('토큰을 다시 읽다가 서버 오류가 나면 보이던 목록을 유지한다', async () => {
  openList();
  await row(mine.name);
  const queryKey = getAgentTokenListQueryKey(me.id);
  load.mockRejectedValueOnce(new ApiError({ httpStatus: 500 }));

  await act(async () => {
    await client.refetchQueries({ queryKey });
    await new Promise<void>((resolve) => setTimeout(resolve));
  });

  expect(client.getQueryState(queryKey)?.status).toBe('error');
  expect(screen.getByRole('listitem', { name: mine.name })).toBeVisible();
  expect(screen.queryByText(failure)).toBeNull();
  expect(screen.queryByText(empty)).toBeNull();
});

it.each([true, false])('계정 전환 시 새 응답 전부터 이전 토큰을 숨긴다 (로그아웃 경유 %s)', async (logout) => {
  openList();
  await row(mine.name);
  const pending = Promise.withResolvers<AgentTokenResponse[]>();
  load.mockReturnValueOnce(pending.promise);
  if (logout) {
    client.setQueryData(getMeQueryKey(), { data: null });
    await screen.findByText('로그인이 필요해요');
    expect(screen.queryByText(mine.name)).toBeNull();
  }

  client.setQueryData(getMeQueryKey(), { data: { id: 'other' } });

  await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
  expect(screen.queryByRole('listitem', { name: mine.name })).toBeNull();
  expect(screen.getByRole('status', { name: '토큰 목록을 불러오는 중' })).toBeVisible();
  pending.resolve([agent]);
  expect(await row(agent.name)).toBeVisible();
  expect(screen.queryByText(mine.name)).toBeNull();
  expect(getAgentTokenListQueryKey('other')).not.toEqual(getAgentTokenListQueryKey(me.id));
});

it.each(['내 정보', '토큰 목록'])('%s 재조회 중 로그인이 만료되면 토큰을 숨기고 로그인을 안내한다', async (target) => {
  openList();
  await row(mine.name);
  jest.mocked(customFetch).mockRejectedValueOnce(new ApiError({ httpStatus: 401 }));

  await client.refetchQueries({ queryKey: target === '내 정보' ? getMeQueryKey() : getAgentTokenListQueryKey(me.id) });

  expect(await screen.findByText('로그인이 필요해요')).toBeVisible();
  expect(screen.queryByText(mine.name)).toBeNull();
});

describe('로그인 만료 뒤 토큰 목록', () => {
  const login = '로그인이 필요해요';
  const expired = new ApiError({ httpStatus: 401 });
  const serverError = new ApiError({ httpStatus: 500 });
  const readMe = jest.fn<Promise<typeof me>, []>();

  beforeEach(() => {
    client.removeQueries({ queryKey: getMeQueryKey() });
    readMe.mockReset().mockResolvedValue(me);
    jest.mocked(customFetch).mockImplementation(async (url) => {
      if (url.endsWith('/api/users/me')) return { data: await readMe() };
      if (url.endsWith('/api/agent-tokens')) return { data: await load() };
      throw new Error(url);
    });
  });

  async function expireLogin(target: '내 정보' | '토큰 목록') {
    const view = openList();
    expect(await row(mine.name)).toBeVisible();
    const profile = target === '내 정보';
    if (profile) readMe.mockRejectedValueOnce(expired);
    else load.mockRejectedValueOnce(expired);
    await client.refetchQueries({ queryKey: profile ? getMeQueryKey() : getAgentTokenListQueryKey(me.id) });
    expect(await screen.findByText(login)).toBeVisible();
    expect(screen.queryByText(mine.name)).toBeNull();
    load.mockClear();
    return view;
  }

  // 응답 뒤 다음 차례에 전달되는 화면 갱신까지 기다린다.
  async function flushUpdates() {
    await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
  }

  function expectLoginPrompt() {
    expect(screen.queryByText(mine.name)).toBeNull();
    expect(screen.queryByText(failure)).toBeNull();
    expect(screen.getByText(login)).toBeVisible();
  }

  it.each([
    ['서버 오류', serverError],
    ['네트워크 오류', new TypeError('연결 실패')],
  ] as const)('토큰을 다시 읽다가 %s가 나도 이전 목록이 보이지 않는다', async (_, error) => {
    await expireLogin('토큰 목록');
    load.mockRejectedValue(error);

    fireEvent(window, new Event('visibilitychange'));
    await waitFor(() => expect(load).toHaveBeenCalled());
    await flushUpdates();

    expectLoginPrompt();
  });

  it('창에 돌아와 토큰을 다시 읽는 동안 로그인을 안내하고 성공하면 새 목록을 보인다', async () => {
    await expireLogin('토큰 목록');
    const pending = Promise.withResolvers<AgentTokenResponse[]>();
    load.mockReturnValue(pending.promise);

    fireEvent(window, new Event('visibilitychange'));
    await waitFor(() => expect(load).toHaveBeenCalled());
    await flushUpdates();
    expectLoginPrompt();

    pending.resolve([agent]);
    expect(await row(agent.name)).toBeVisible();
    expect(screen.queryByText(mine.name)).toBeNull();
    expect(screen.queryByText(login)).toBeNull();
  });

  it('화면을 다시 열어 토큰 조회에 실패해도 이전 목록이 보이지 않는다', async () => {
    const view = await expireLogin('토큰 목록');
    view.unmount();
    load.mockRejectedValue(serverError);

    renderList();
    await waitFor(() => expect(load).toHaveBeenCalled());
    await flushUpdates();

    expect(screen.queryByText(mine.name)).toBeNull();
  });

  it('다른 화면에서 로그인이 만료되고 내 정보 조회도 실패하면 돌아와도 이전 목록이 보이지 않는다', async () => {
    const view = openList();
    expect(await row(mine.name)).toBeVisible();
    view.unmount();

    readMe.mockRejectedValueOnce(expired).mockRejectedValue(serverError);
    const profile = { queryKey: getMeQueryKey() };
    await expect(client.refetchQueries(profile, { throwOnError: true })).rejects.toBe(expired);
    await expect(client.refetchQueries(profile, { throwOnError: true })).rejects.toBe(serverError);

    const pending = Promise.withResolvers<AgentTokenResponse[]>();
    load.mockClear().mockReturnValue(pending.promise);
    renderList();
    await waitFor(() => expect(load).toHaveBeenCalled());
    await flushUpdates();
    const whileLoading = screen.queryByText(mine.name);

    await act(async () => pending.reject(serverError));
    await flushUpdates();
    const afterFailure = screen.queryByText(mine.name);
    expect({ whileLoading, afterFailure }).toEqual({ whileLoading: null, afterFailure: null });
  });

  describe.each(['같은 화면에서', '화면을 다시 열어'])('%s 내 정보를 다시 읽지 못한 경우', (when) => {
    let pending: PromiseWithResolvers<AgentTokenResponse[]>;

    beforeEach(async () => {
      const view = await expireLogin('내 정보');
      readMe.mockClear().mockRejectedValue(serverError);
      pending = Promise.withResolvers<AgentTokenResponse[]>();
      load.mockReturnValue(pending.promise);

      if (when === '화면을 다시 열어') {
        view.unmount();
        renderList();
      } else {
        await client.refetchQueries({ queryKey: getMeQueryKey() });
      }
      await waitFor(() => expect(readMe).toHaveBeenCalled());
      await waitFor(() => expect(load).toHaveBeenCalled());
      await flushUpdates();
    });

    it('토큰을 다시 읽는 동안 이전 목록이 보이지 않는다', () => {
      expect(screen.queryByText(mine.name)).toBeNull();
    });

    it('토큰 조회도 실패하면 이전 목록이 보이지 않는다', async () => {
      await act(async () => pending.reject(serverError));
      await flushUpdates();

      expect(screen.queryByText(mine.name)).toBeNull();
    });

    it('토큰 조회가 성공하면 새로 받은 목록을 보인다', async () => {
      await act(async () => pending.reject(serverError));
      await flushUpdates();
      load.mockResolvedValue([agent]);
      fireEvent(window, new Event('visibilitychange'));

      expect(await row(agent.name)).toBeVisible();
      expect(screen.queryByText(mine.name)).toBeNull();
      expect(screen.queryByText(login)).toBeNull();
    });
  });

  it.each(['내 정보', '토큰 목록'])(
    '첫 %s 조회에서 로그인이 만료되면 다시 읽는 동안에도 로그인을 안내한다',
    async (target) => {
      const read = target === '내 정보' ? readMe : load;
      const pending = Promise.withResolvers<never>();
      read.mockRejectedValueOnce(expired).mockReturnValueOnce(pending.promise);
      openList();
      expect(await screen.findByText(login)).toBeVisible();

      fireEvent(window, new Event('visibilitychange'));
      await waitFor(() => expect(read).toHaveBeenCalledTimes(2));
      await flushUpdates();
      expectLoginPrompt();
    },
  );

  it.each(['내 정보', '토큰 목록'])(
    '첫 %s 조회에서 로그인이 만료되고 다시 읽기에 실패해도 로그인을 안내한다',
    async (target) => {
      const read = target === '내 정보' ? readMe : load;
      read.mockRejectedValueOnce(expired).mockRejectedValueOnce(serverError);
      openList();
      expect(await screen.findByText(login)).toBeVisible();

      fireEvent(window, new Event('visibilitychange'));
      await waitFor(() => expect(read).toHaveBeenCalledTimes(2));
      await flushUpdates();
      expectLoginPrompt();
    },
  );
});

it('프로필에서 이름을 저장하면 열어 둔 토큰 목록을 다시 읽어 새 이름을 보인다', async () => {
  openList();
  await screen.findByRole('link', { name: me.name });
  const { result } = renderHook(useUpdateMyProfile, { wrapper: ReactQueryProvider });
  const saved = { ...me, name: '김두리' };
  load.mockResolvedValue([{ ...mine, account: saved }]);
  jest
    .mocked(customFetch)
    .mockImplementation(async (url) => (url.endsWith('/api/users/me') ? { data: saved } : { data: await load() }));

  await act(() => result.current.mutateAsync({ userId: me.id, changes: { name: saved.name }, imageFile: null }));

  expect(await screen.findByRole('link', { name: saved.name })).toHaveAttribute('href', '/users/me');
  expect(load).toHaveBeenCalledTimes(2);
  expect(screen.queryByText(me.name)).toBeNull();
});
