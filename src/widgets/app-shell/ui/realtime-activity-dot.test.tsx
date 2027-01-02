import { act, render, screen, within } from '@testing-library/react';

import { useGetNotificationList } from '@/entities/notification';
import { RealtimeConnection } from '@/features/realtime';
import { FakeEventSource } from '@/shared/api/fake-event-source';
import type { NotificationUnreadCountResponse } from '@/shared/api/generated';
import { getQueryClient, ReactQueryProvider } from '@/shared/api/react-query-provider';
import { stubViewportWidth } from '@/shared/lib/stub-viewport-width';
import { TooltipProvider } from '@/shared/ui/tooltip';
import { AppShell } from '@/widgets/app-shell/ui/app-shell';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
  usePathname: () => '/posts',
  useSearchParams: () => new URLSearchParams(),
}));

const UNREAD_COUNT_PATH = '/api/notifications/unread-count';
const NEW_NOTIFICATION = '압록희님이 댓글을 남겼습니다.';

let serverUnreadCount: number;
let serverNotifications: string[];
let unreadCountDelay: Promise<void> | undefined;

const respond = async (input: Parameters<typeof fetch>[0]) => {
  const { pathname } = new URL(String(input));
  const dataByPath: Record<string, unknown> = {
    '/api/users/me': { id: 'my-id', name: '압록희', email: 'me@example.com', profileImageUrl: '' },
    [UNREAD_COUNT_PATH]: { unreadCount: serverUnreadCount },
    '/api/notifications': { content: serverNotifications.map((text) => ({ id: text, payloadHtml: text })) },
  };
  if (pathname === UNREAD_COUNT_PATH) await unreadCountDelay;

  return {
    ok: true,
    status: 200,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ status: 200, message: '', data: dataByPath[pathname] }),
  } as Response;
};

// 알림 목록이 있는 활동 화면은 위층(views)이라 여기서 가져올 수 없어, 같은 조회로 목록만 그린다.
function OpenNotificationList() {
  const { data: notifications = [] } = useGetNotificationList();

  return notifications.map(({ id, payloadHtml }) => <p key={id}>{payloadHtml}</p>);
}

const settle = async () => {
  for (let round = 0; round < 5; round += 1) {
    await act(() => jest.advanceTimersByTimeAsync(1));
  }
};

const receive = async (eventName: string, data: unknown) => {
  expect(FakeEventSource.active).toHaveLength(1);
  await act(async () => FakeEventSource.active[0].receive(eventName, data));
  await settle();
};

const receiveUnreadCount = (unreadCount: number) => {
  const data: NotificationUnreadCountResponse = { unreadCount };
  return receive('notification-unread-count-changed', data);
};

const hasActivityDot = () =>
  within(screen.getByRole('navigation', { name: '하단 메뉴' })).queryByTestId('unread-dot-activity') !== null;

const openPageWithNotificationList = async () => {
  render(
    <>
      <RealtimeConnection />
      <TooltipProvider>
        <AppShell>
          <OpenNotificationList />
        </AppShell>
      </TooltipProvider>
    </>,
    { wrapper: ReactQueryProvider },
  );
  await settle();
  expect(hasActivityDot()).toBe(false);
  expect(screen.queryByText(NEW_NOTIFICATION)).not.toBeInTheDocument();
};

describe('화면을 그대로 둔 사람의 활동 점', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    stubViewportWidth(390);
    jest.useFakeTimers();
    FakeEventSource.install();
    serverUnreadCount = 0;
    serverNotifications = [];
    unreadCountDelay = undefined;
    global.fetch = jest.fn(respond);
  });

  afterEach(() => {
    getQueryClient().clear();
    global.fetch = originalFetch;
    jest.useRealTimers();
  });

  it('안 읽은 수를 받으면 활동에 점이 생기고 열려 있는 목록이 바뀌며, 0을 받으면 점이 사라진다', async () => {
    await openPageWithNotificationList();

    serverNotifications = [NEW_NOTIFICATION];
    await receiveUnreadCount(3);
    expect(hasActivityDot()).toBe(true);
    expect(screen.getByText(NEW_NOTIFICATION)).toBeInTheDocument();

    serverNotifications = [];
    await receiveUnreadCount(0);
    expect(hasActivityDot()).toBe(false);
    expect(screen.queryByText(NEW_NOTIFICATION)).not.toBeInTheDocument();
  });

  it('연결되면 끊긴 동안 바뀐 안 읽은 수와 열려 있는 목록을 다시 읽고, 늦게 온 옛 수로 사라진 점을 되살리지 않는다', async () => {
    await openPageWithNotificationList();

    serverUnreadCount = 2;
    serverNotifications = [NEW_NOTIFICATION];
    await receive('connected', {});
    expect(hasActivityDot()).toBe(true);
    expect(screen.getByText(NEW_NOTIFICATION)).toBeInTheDocument();

    let finishSlowResponse = () => {};
    unreadCountDelay = new Promise((resolve) => (finishSlowResponse = resolve));
    await receive('connected', {});
    unreadCountDelay = undefined;
    serverUnreadCount = 0;
    await receiveUnreadCount(0);
    finishSlowResponse();
    await settle();
    expect(hasActivityDot()).toBe(false);
  });

  it('첫 조회가 끝나기 전에 새 수를 받아도 늦게 온 옛 수(0)로 점을 지우지 않는다', async () => {
    let finishSlowResponse = () => {};
    unreadCountDelay = new Promise((resolve) => (finishSlowResponse = resolve));
    await openPageWithNotificationList();

    unreadCountDelay = undefined;
    serverUnreadCount = 3;
    await receiveUnreadCount(3);
    finishSlowResponse();
    await settle();

    expect(hasActivityDot()).toBe(true);
  });
});
