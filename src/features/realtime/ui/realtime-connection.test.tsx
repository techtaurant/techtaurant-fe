import { act, render } from '@testing-library/react';
import { StrictMode } from 'react';

import { RealtimeConnection } from '@/features/realtime/ui/realtime-connection';
import { FakeEventSource } from '@/shared/api/fake-event-source';
import { getGetMeApiQueryKey, prefetchGetMeApiQuery } from '@/shared/api/generated';
import { getQueryClient, ReactQueryProvider } from '@/shared/api/react-query-provider';
import { API_BASE_URL } from '@/shared/config';

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HEARTBEAT_INTERVAL = 20 * SECOND;
const ME_PATH = '/api/users/me';
const UNREAD_COUNT_PATH = '/api/notifications/unread-count';
const ME = { id: 'my-id', name: '압록희', email: 'me@example.com', profileImageUrl: '' };
const OTHER_ACCOUNT = { id: 'other-id', name: '두리', email: 'other@example.com', profileImageUrl: '' };

let statusByPath: Record<string, number>;
let dataByPath: Record<string, unknown>;

// 적지 않은 주소는 401이다. 토큰을 새로 받는 요청도 여기에 들어 실패한다.
const respond = async (input: Parameters<typeof fetch>[0]) => {
  const { pathname } = new URL(String(input));
  const status = statusByPath[pathname] ?? 401;
  const response = {
    ok: status === 200,
    status,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ status: status === 401 ? 3008 : status, message: '', data: dataByPath[pathname] }),
    clone: () => response,
  };

  return response as unknown as Response;
};

const fetchMock = jest.fn<Promise<Response>, Parameters<typeof fetch>>();

const countUnreadCountRequests = () =>
  fetchMock.mock.calls.filter(([input]) => new URL(String(input)).pathname === UNREAD_COUNT_PATH).length;

const passTime = (milliseconds: number) => act(() => jest.advanceTimersByTimeAsync(milliseconds));
const passTimeUntil = (timestamp: number) => passTime(timestamp - Date.now());
const trigger = (occur: () => void) => act(async () => occur());

// 응답을 받아 화면에 반영하기까지 타이머가 몇 번 이어지므로 조금씩 나눠 흘린다.
const settle = async () => {
  for (let round = 0; round < 5; round += 1) {
    await passTime(1);
  }
};

const passTimeWithHeartbeats = async (milliseconds: number) => {
  for (let remaining = milliseconds; remaining > 0; remaining -= HEARTBEAT_INTERVAL) {
    await passTime(Math.min(remaining, HEARTBEAT_INTERVAL));
    await trigger(() => FakeEventSource.active.forEach((connection) => connection.receive('heartbeat', {})));
  }
};

const setTabVisibility = (visibility: DocumentVisibilityState) =>
  trigger(() => {
    jest.spyOn(document, 'visibilityState', 'get').mockReturnValue(visibility);
    jest.spyOn(document, 'hidden', 'get').mockReturnValue(visibility === 'hidden');
    document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
  });

const getOnlyConnection = () => {
  expect(FakeEventSource.active).toHaveLength(1);
  return FakeEventSource.active[0];
};

const connect = (connection: FakeEventSource) =>
  trigger(() => {
    connection.accept();
    connection.receive('connected', {});
  });

// 내 정보가 이미 있어야 StrictMode가 연결하는 effect를 두 번 실행한다.
const openLoggedInTab = async () => {
  await prefetchGetMeApiQuery(getQueryClient());
  const tab = render(
    <StrictMode>
      <RealtimeConnection />
    </StrictMode>,
    { wrapper: ReactQueryProvider },
  );
  await settle();

  return tab;
};

const logOutInAnotherTab = () => {
  statusByPath = {};
};

const logInFromAnotherTab = (account = ME) => {
  statusByPath = { [ME_PATH]: 200, [UNREAD_COUNT_PATH]: 200 };
  dataByPath[ME_PATH] = account;
};

// 화면을 옮기면 그 화면의 부품이 내 정보를 다시 조회한다.
const refetchMe = async () => {
  await trigger(() => void getQueryClient().refetchQueries({ queryKey: getGetMeApiQueryKey() }));
  await settle();
};

const stopAfterLogout = async () => {
  const connection = getOnlyConnection();
  logOutInAnotherTab();
  await trigger(() => connection.reject());
  await passTime(SECOND);
  await settle();
  expect(FakeEventSource.active).toHaveLength(0);
};

describe('탭의 실시간 연결', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.useFakeTimers();
    FakeEventSource.install();
    statusByPath = { [ME_PATH]: 200, [UNREAD_COUNT_PATH]: 200 };
    dataByPath = { [ME_PATH]: ME, [UNREAD_COUNT_PATH]: { unreadCount: 0 } };
    fetchMock.mockReset().mockImplementation(respond);
    global.fetch = fetchMock;
  });

  afterEach(() => {
    getQueryClient().clear();
    global.fetch = originalFetch;
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it('로그인한 탭은 쿠키를 싣는 연결을 하나만 열고, 로그인하지 않은 탭은 열지 않는다', async () => {
    const firstTab = render(<RealtimeConnection />, { wrapper: ReactQueryProvider });
    await settle();
    const connection = getOnlyConnection();
    const [address, query] = connection.url.split('?');
    expect(address).toBe(`${API_BASE_URL}/api/events/stream`);
    expect(new URLSearchParams(query).get('connectionId')).toMatch(/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);
    expect(connection.withCredentials).toBe(true);

    await trigger(() => connection.reject());
    firstTab.unmount();
    await passTime(5 * MINUTE);
    expect(FakeEventSource.active).toHaveLength(0);

    const secondTab = await openLoggedInTab();
    getOnlyConnection();
    secondTab.unmount();
    expect(FakeEventSource.active).toHaveLength(0);

    getQueryClient().clear();
    statusByPath = {};
    FakeEventSource.install();
    render(<RealtimeConnection />, { wrapper: ReactQueryProvider });
    await passTime(5 * MINUTE);
    expect(FakeEventSource.created).toHaveLength(0);
  });

  it('서버가 거절하면 1초 뒤 안 읽은 수를 조회하고 다시 열며, 계속 거절하면 두 배씩 60초까지 기다린다', async () => {
    await openLoggedInTab();

    const expectReopenedAfter = async (seconds: number) => {
      const requestCount = countUnreadCountRequests();
      const dueAt = Date.now() + seconds * SECOND;
      const connection = getOnlyConnection();
      await trigger(() => connection.reject());

      await passTimeUntil(dueAt - 1);
      expect(FakeEventSource.active).toHaveLength(0);
      expect(countUnreadCountRequests()).toBe(requestCount);

      await passTimeUntil(dueAt);
      await settle();
      expect(countUnreadCountRequests()).toBe(requestCount + 1);
      getOnlyConnection();
    };

    for (const seconds of [1, 2, 4, 8, 16, 32, 60, 60]) {
      await expectReopenedAfter(seconds);
    }

    await connect(getOnlyConnection());
    await settle();
    await expectReopenedAfter(1);
    expect(new Set(FakeEventSource.created.map(({ url }) => url)).size).toBe(1);
  });

  it('안 읽은 수만 401이면 다시 열고, 내 정보까지 401이면 더 열지 않는다', async () => {
    await openLoggedInTab();
    const connection = getOnlyConnection();
    statusByPath[UNREAD_COUNT_PATH] = 401;
    await trigger(() => connection.reject());
    await passTime(SECOND);
    await settle();
    const reopenedConnection = getOnlyConnection();

    statusByPath[ME_PATH] = 401;
    await trigger(() => reopenedConnection.reject());
    await passTime(2 * SECOND);
    await settle();
    const requestCount = countUnreadCountRequests();
    await passTime(10 * MINUTE);

    expect(FakeEventSource.active).toHaveLength(0);
    expect(countUnreadCountRequests()).toBe(requestCount);
  });

  it('거절된 뒤 조회가 502로 실패하면 로그아웃으로 보지 않고 간격을 늘려 다시 시도한다', async () => {
    await openLoggedInTab();
    const connection = getOnlyConnection();
    const rejectedAt = Date.now();
    const requestCount = countUnreadCountRequests();

    const expectAttemptAt = async (seconds: number, attemptCount: number) => {
      await passTimeUntil(rejectedAt + seconds * SECOND - 1);
      expect(countUnreadCountRequests()).toBe(requestCount + attemptCount - 1);
      await passTimeUntil(rejectedAt + seconds * SECOND);
      await settle();
      expect(countUnreadCountRequests()).toBe(requestCount + attemptCount);
    };

    statusByPath = { [ME_PATH]: 200, [UNREAD_COUNT_PATH]: 502 };
    await trigger(() => connection.reject());
    await expectAttemptAt(1, 1);
    expect(FakeEventSource.active).toHaveLength(0);

    statusByPath = { [ME_PATH]: 502, [UNREAD_COUNT_PATH]: 401 };
    await expectAttemptAt(3, 2);
    expect(FakeEventSource.active).toHaveLength(0);

    statusByPath = { [ME_PATH]: 200, [UNREAD_COUNT_PATH]: 200 };
    await expectAttemptAt(7, 3);
    getOnlyConnection();
  });

  it('브라우저가 스스로 다시 연결하는 동안에는 새로 열지 않는다', async () => {
    await openLoggedInTab();
    const connection = getOnlyConnection();
    await connect(connection);

    for (let attempt = 0; attempt < 3; attempt += 1) {
      await trigger(() => connection.loseNetwork());
      await passTime(5 * SECOND);
      expect(getOnlyConnection()).toBe(connection);
    }

    await connect(connection);
    await passTime(59 * SECOND);
    expect(getOnlyConnection()).toBe(connection);
  });

  it('탭을 59초 가렸다가 보면 연결이 그대로고, 60초 가리면 닫았다가 다시 볼 때 연다', async () => {
    await openLoggedInTab();
    const connection = getOnlyConnection();
    await connect(connection);

    await setTabVisibility('hidden');
    await passTimeWithHeartbeats(59 * SECOND);
    await setTabVisibility('visible');
    await passTimeWithHeartbeats(MINUTE);
    expect(getOnlyConnection()).toBe(connection);

    await setTabVisibility('hidden');
    await passTimeWithHeartbeats(MINUTE - 1);
    expect(getOnlyConnection()).toBe(connection);
    await passTime(1);
    expect(FakeEventSource.active).toHaveLength(0);

    const requestCount = countUnreadCountRequests();
    await trigger(() => {
      connection.receive('heartbeat', {});
      connection.reject();
    });
    await passTime(5 * MINUTE);
    expect(FakeEventSource.active).toHaveLength(0);
    expect(countUnreadCountRequests()).toBe(requestCount);

    await setTabVisibility('visible');
    await settle();
    getOnlyConnection();
  });

  it('60초 동안 이벤트가 하나도 오지 않으면 닫고 다시 연다', async () => {
    await openLoggedInTab();
    const connection = getOnlyConnection();
    await connect(connection);
    await passTime(50 * SECOND);
    await trigger(() => connection.receive('heartbeat', {}));

    const expectReplacedAfterSilence = async (silentConnection: FakeEventSource, silentSince: number) => {
      await passTimeUntil(silentSince + MINUTE - 1);
      expect(getOnlyConnection()).toBe(silentConnection);
      await passTimeUntil(silentSince + MINUTE);
      await settle();
      expect(getOnlyConnection()).not.toBe(silentConnection);
    };

    const silentSince = Date.now();
    await expectReplacedAfterSilence(connection, silentSince);
    await expectReplacedAfterSilence(getOnlyConnection(), silentSince + MINUTE);
  });

  it('로그인이 풀려 멈춘 탭은 스스로 요청하지 않고, 잠깐 가린 사이 다시 로그인했으면 돌아올 때 연결을 하나만 연다', async () => {
    await openLoggedInTab();
    await stopAfterLogout();
    const requestCount = fetchMock.mock.calls.length;
    const createdCount = FakeEventSource.created.length;
    await passTime(10 * MINUTE);
    expect(fetchMock.mock.calls).toHaveLength(requestCount);
    expect(FakeEventSource.created).toHaveLength(createdCount);

    await setTabVisibility('hidden');
    logInFromAnotherTab();
    await passTime(30 * SECOND);
    await setTabVisibility('visible');
    await settle();

    getOnlyConnection();
    expect(FakeEventSource.created).toHaveLength(createdCount + 1);
  });

  it('멈춘 탭을 가리지 않았어도 내 정보를 다시 받으면 연결을 하나만 열고, 받지 못하면 열지 않는다', async () => {
    await openLoggedInTab();

    for (let logoutCount = 0; logoutCount < 2; logoutCount += 1) {
      await stopAfterLogout();
      const createdCount = FakeEventSource.created.length;
      for (const status of [401, 502]) {
        statusByPath[ME_PATH] = status;
        await refetchMe();
        expect(FakeEventSource.created).toHaveLength(createdCount);
      }

      logInFromAnotherTab();
      await refetchMe();
      const connection = getOnlyConnection();
      await connect(connection);
      await refetchMe();
      expect(getOnlyConnection()).toBe(connection);
      expect(FakeEventSource.created).toHaveLength(createdCount + 1);
    }
  });

  it('멈춘 탭도 60초 넘게 가렸다가 보면, 내 정보를 아직 받지 못했어도 연결을 하나만 연다', async () => {
    await openLoggedInTab();
    await stopAfterLogout();
    const createdCount = FakeEventSource.created.length;

    await setTabVisibility('hidden');
    await passTime(MINUTE);
    logInFromAnotherTab();
    statusByPath[ME_PATH] = 502;
    await setTabVisibility('visible');
    await settle();
    const connection = getOnlyConnection();

    statusByPath[ME_PATH] = 200;
    await refetchMe();
    expect(getOnlyConnection()).toBe(connection);
    expect(FakeEventSource.created).toHaveLength(createdCount + 1);
  });

  it('연결이 멀쩡하면 내 정보 조회가 실패해도 닫지 않는다', async () => {
    await openLoggedInTab();
    const connection = getOnlyConnection();
    await connect(connection);

    for (const status of [401, 502, 200]) {
      statusByPath[ME_PATH] = status;
      await refetchMe();
      expect(getOnlyConnection()).toBe(connection);
    }
  });

  it('다른 계정으로 로그인하면 연결 중이었든 멈췄든 그 계정의 연결을 하나만 연다', async () => {
    await openLoggedInTab();
    const connection = getOnlyConnection();
    await connect(connection);

    logInFromAnotherTab(OTHER_ACCOUNT);
    await refetchMe();
    expect(getOnlyConnection()).not.toBe(connection);
    expect(FakeEventSource.created.at(-2)).toBe(connection);

    await stopAfterLogout();
    const createdCount = FakeEventSource.created.length;
    logInFromAnotherTab(ME);
    await refetchMe();
    getOnlyConnection();
    expect(FakeEventSource.created).toHaveLength(createdCount + 1);
  });

  it('멈춘 채 화면이 사라지면 다시 로그인해도 연결을 열지 않는다', async () => {
    const tab = await openLoggedInTab();
    await stopAfterLogout();
    tab.unmount();
    const createdCount = FakeEventSource.created.length;

    logInFromAnotherTab();
    await refetchMe();
    await passTime(5 * MINUTE);

    expect(FakeEventSource.created).toHaveLength(createdCount);
  });
});
