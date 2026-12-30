import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

import { getMyRoomsQueryKey } from '@/entities/room';
import { createJoinedRoom } from '@/entities/room/testing/create-joined-room';
import { createRoomViewerState } from '@/entities/room/testing/create-room-viewer-state';
import { getMeQueryKey } from '@/entities/user';
import { RoomMembershipActions } from '@/features/room-membership';
import { useUserBlock } from '@/features/user-block';
import { getQueryClient, ReactQueryProvider } from '@/shared/api/react-query-provider';
import { stubViewportWidth } from '@/shared/lib/stub-viewport-width';
import { TooltipProvider } from '@/shared/ui/tooltip';
import { AppShell } from '@/widgets/app-shell/ui/app-shell';

jest.mock('next/navigation', () => ({
  usePathname: jest.fn(),
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: jest.fn() }),
}));

const me = { id: 'me', name: '하나' };
const room = createJoinedRoom({ name: 'postgresql', unreadCount: 12 });
const readRoom = { ...room, unreadCount: 0 };
const client = getQueryClient();
const originalFetch = global.fetch;
const readRooms = jest.fn<Promise<Response>, []>();
const refresh = jest.fn<Promise<Response>, []>();
const respond = (data: unknown, status = 200, code = status) => {
  const response = {
    ok: status === 200,
    status,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ data, status: code }),
    clone: () => response,
  };
  return response as unknown as Response;
};
const openSidebar = (children?: ReactNode) => {
  render(
    <ReactQueryProvider>
      <TooltipProvider>
        <AppShell>{children}</AppShell>
      </TooltipProvider>
    </ReactQueryProvider>,
  );
  return within(document.getElementById('primary-sidebar')!);
};
function BlockButton() {
  const { blockUser } = useUserBlock({ userId: 'author', onSuccess: jest.fn(), onError: jest.fn() });
  return <button onClick={blockUser}>차단</button>;
}

describe('참여한 방', () => {
  beforeEach(() => {
    stubViewportWidth(1440);
    jest.mocked(usePathname).mockReturnValue('/search');
    client.setQueryData(getMeQueryKey(), { data: me });
    readRooms.mockReset().mockResolvedValue(respond([room]));
    refresh.mockReset().mockResolvedValue(respond(null, 401, 3008));
    global.fetch = async (url) => {
      const { pathname } = new URL(String(url));
      if (pathname === '/api/users/me/rooms') return readRooms();
      if (pathname === '/open-api/auth/refresh') return refresh();
      if (pathname === '/api/notifications/unread-count') return respond({ unreadCount: 0 });
      throw new Error(`뜻밖의 요청: ${pathname}`);
    };
  });
  afterEach(() => {
    client.clear();
    global.fetch = originalFetch;
  });

  it('참여 순서대로 12개와 99+를 보이고 0은 숨기며 정확히 일치하는 첫 방만 현재 항목이다', async () => {
    readRooms.mockResolvedValue(
      respond([
        room,
        createJoinedRoom({ id: room.id + '2', name: 'Go', unreadCount: 100 }),
        createJoinedRoom({ id: '3', name: 'Rust', isMuted: true }),
      ]),
    );
    jest.mocked(usePathname).mockReturnValue(`/rooms/${room.id}`);
    const sidebar = openSidebar();

    const list = within(await sidebar.findByRole('navigation', { name: '참여한 방' }));
    const rows = await list.findAllByRole('link');
    expect(rows.map((row) => row.getAttribute('href'))).toEqual([
      `/rooms/${room.id}`,
      `/rooms/${room.id}2`,
      '/rooms/3',
    ]);
    expect(rows[0]).toHaveAccessibleName('postgresql 12개 안 읽음');
    expect(within(rows[0]).getByText('12')).toBeInTheDocument();
    expect(within(rows[1]).getByText('99+')).toBeInTheDocument();
    expect(rows[2]).toHaveTextContent(/^Rust$/);
    expect(list.getAllByRole('link', { current: 'page' })).toEqual([rows[0]]);
  });

  it('불러올 때는 제목만 있고 빈 목록이면 방 둘러보기로 간다', async () => {
    const pending = Promise.withResolvers<Response>();
    readRooms.mockReturnValue(pending.promise);
    const sidebar = openSidebar();
    expect(await sidebar.findByText('참여한 방')).toBeInTheDocument();
    expect(sidebar.queryByText('참여한 방이 없어요')).not.toBeInTheDocument();
    expect(sidebar.queryByRole('link', { name: '방 둘러보기' })).not.toBeInTheDocument();

    pending.resolve(respond([]));
    expect(await sidebar.findByText('참여한 방이 없어요')).toBeInTheDocument();
    expect(sidebar.getByRole('link', { name: '방 둘러보기' })).toHaveAttribute('href', '/rooms');
  });

  it('조회 실패 시 묶음만 숨기고 방 메뉴와 내 프로필은 남긴다', async () => {
    readRooms.mockResolvedValue(respond(null, 500));
    const sidebar = openSidebar();
    await waitFor(() => expect(readRooms).toHaveBeenCalled());
    await waitFor(() => expect(client.isFetching()).toBe(0));
    await waitFor(() => expect(sidebar.queryByText('참여한 방')).not.toBeInTheDocument());
    expect(sidebar.getByRole('link', { name: '방' })).toBeInTheDocument();
    expect(sidebar.getByRole('button', { name: /내 프로필/ })).toBeInTheDocument();
  });

  it('방에 들어가도 수가 남고 읽음 처리로 공유 캐시가 바뀌면 숫자와 점이 사라진다', async () => {
    jest.mocked(usePathname).mockReturnValue(`/rooms/${room.id}`);
    const sidebar = openSidebar();
    await sidebar.findByRole('link', { name: 'postgresql 12개 안 읽음' });
    expect(sidebar.getByTestId('unread-dot-rooms')).toBeInTheDocument();

    act(() => {
      client.setQueryData(getMyRoomsQueryKey(), { data: [readRoom] });
    });

    expect(await sidebar.findByRole('link', { name: 'postgresql' })).toHaveTextContent(/^postgresql$/);
    expect(sidebar.queryByTestId('unread-dot-rooms')).not.toBeInTheDocument();
  });

  it('내 정보 재조회가 401이면 기존 방과 점을 숨긴다', async () => {
    const sidebar = openSidebar();
    await sidebar.findByText(room.name);
    global.fetch = async () => respond(null, 401, 3008);
    await client.refetchQueries({ queryKey: getMeQueryKey() });
    await waitFor(() => expect(sidebar.queryByText('참여한 방')).not.toBeInTheDocument());
    expect(sidebar.queryByTestId('unread-dot-rooms')).not.toBeInTheDocument();
  });

  it.each([true, false])(
    '로그아웃을 거쳐 다른 계정으로 바꾸는지와 관계없이 앞 사람의 방과 점을 숨긴다 (로그아웃 %s)',
    async (logout) => {
      const sidebar = openSidebar();
      await sidebar.findByText(room.name);
      const pending = Promise.withResolvers<Response>();
      readRooms.mockReturnValue(pending.promise);
      const expectHidden = () => {
        expect(sidebar.queryByText(room.name)).not.toBeInTheDocument();
        expect(sidebar.queryByTestId('unread-dot-rooms')).not.toBeInTheDocument();
      };
      if (logout) {
        client.setQueryData(getMeQueryKey(), { data: null });
        await sidebar.findByRole('button', { name: '로그인' });
        expectHidden();
      }
      client.setQueryData(getMeQueryKey(), { data: { id: 'other', name: '두리' } });
      await sidebar.findByRole('button', { name: '두리 내 프로필' });
      expectHidden();
      pending.resolve(respond([]));
      expect(await sidebar.findByText('참여한 방이 없어요')).toBeInTheDocument();
    },
  );

  it.each([true, false])('창에 돌아와 로그인이 만료되면 갱신 성공 시에만 다시 요청한다 (성공 %s)', async (success) => {
    const sidebar = openSidebar();
    await sidebar.findByText(room.name);
    readRooms.mockResolvedValueOnce(respond(null, 401, 3003)).mockResolvedValue(respond([readRoom]));
    if (success) refresh.mockResolvedValue(respond(null));

    fireEvent(window, new Event('visibilitychange'));

    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(sidebar.queryByTestId('unread-dot-rooms')).not.toBeInTheDocument());
    expect(readRooms).toHaveBeenCalledTimes(success ? 3 : 2);
    if (success) expect(sidebar.getByRole('link', { name: 'postgresql' })).toBeInTheDocument();
    else expect(sidebar.queryByText('참여한 방')).not.toBeInTheDocument();
  });

  it.each([
    ['참여', '참여하기', 'POST', 'join', false, false],
    ['나가기', '참여 중', 'DELETE', 'join', true, false],
    ['알림 끄기', '알림 끄기', 'POST', 'mute', true, false],
    ['알림 켜기', '알림 끄기', 'DELETE', 'mute', true, true],
    ['차단', '차단', 'POST', 'ban', true, false],
  ] as const)(
    '%s 성공 뒤에 참여한 방과 안 읽은 수를 다시 읽는다',
    async (_, label, method, action, isJoined, isMuted) => {
      const fetchBeforeChange = global.fetch;
      const path = action === 'ban' ? '/api/users/author/ban' : `/api/rooms/${room.id}/${action}`;
      const before = isMuted ? { ...readRoom, isMuted } : room;
      const after = !isJoined || isMuted ? room : { ...readRoom, isMuted: action === 'mute' };
      readRooms.mockResolvedValue(respond(isJoined ? [before] : []));
      global.fetch = async (url, init) => {
        const { pathname } = new URL(String(url));
        if (pathname === '/api/rooms/me/states') return respond([createRoomViewerState({ isJoined, isMuted })]);
        if (pathname !== path || init?.method !== method) return fetchBeforeChange(url, init);
        readRooms.mockResolvedValue(respond(action === 'join' && isJoined ? [] : [after]));
        return respond(null);
      };
      const sidebar = openSidebar(action === 'ban' ? <BlockButton /> : <RoomMembershipActions roomId={room.id} />);
      await sidebar.findByText(isJoined ? room.name : '참여한 방이 없어요');

      fireEvent.click(await screen.findByRole('button', { name: label }));

      if (action === 'join' && isJoined) await sidebar.findByText('참여한 방이 없어요');
      else await sidebar.findByRole('link', { name: after.unreadCount ? 'postgresql 12개 안 읽음' : 'postgresql' });
      expect(readRooms).toHaveBeenCalledTimes(2);
      expect(sidebar.queryAllByTestId('unread-dot-rooms')).toHaveLength(after.unreadCount ? 1 : 0);
    },
  );
});
