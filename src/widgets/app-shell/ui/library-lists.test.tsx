import { act, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

import { getMyOrganizationFollowsQueryKey } from '@/entities/organization';
import { createOrganization } from '@/entities/organization/testing/create-organization';
import { getMyRoomsQueryKey } from '@/entities/room';
import { createJoinedRoom } from '@/entities/room/testing/create-joined-room';
import { createRoomViewerState } from '@/entities/room/testing/create-room-viewer-state';
import { getMeQueryKey } from '@/entities/user';
import { useUpdateOrganization } from '@/features/organization-edit';
import { OrganizationFollowButton } from '@/features/organization-follow';
import { RealtimeConnection } from '@/features/realtime';
import { RoomMembershipActions } from '@/features/room-membership';
import { useUserBlock } from '@/features/user-block';
import { FakeEventSource } from '@/shared/api/fake-event-source';
import {
  type PostOrganizationResponse,
  type RoomUnreadCountPayload,
  useGetMyOrganizationFollowsApi,
} from '@/shared/api/generated';
import { getQueryClient, ReactQueryProvider } from '@/shared/api/react-query-provider';
import { stubViewportWidth } from '@/shared/lib/stub-viewport-width';
import { toast } from '@/shared/ui/toast';
import { TooltipProvider } from '@/shared/ui/tooltip';
import { AppShell } from '@/widgets/app-shell/ui/app-shell';

jest.mock('next/navigation', () => ({
  usePathname: jest.fn(),
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: jest.fn(), refresh: jest.fn() }),
}));

const me = { id: 'me', name: '하나' };
const room = createJoinedRoom({ name: 'postgresql', unreadCount: 12 });
const readRoom = { ...room, unreadCount: 0 };
const client = getQueryClient();
const originalFetch = global.fetch;
const readRooms = jest.fn<Promise<Response>, []>();
const readFollows = jest.fn<Promise<Response>, []>();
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
const createShell = (children?: ReactNode) => (
  <ReactQueryProvider>
    <TooltipProvider>
      <AppShell>{children}</AppShell>
    </TooltipProvider>
  </ReactQueryProvider>
);
const openSidebar = (children?: ReactNode) => {
  render(createShell(children));
  return within(document.getElementById('primary-sidebar')!);
};
function BlockButton() {
  const { blockUser } = useUserBlock({ userId: 'author', onSuccess: jest.fn(), onError: jest.fn() });
  return <button onClick={blockUser}>차단</button>;
}

beforeEach(() => {
  stubViewportWidth(1440);
  jest.mocked(usePathname).mockReturnValue('/search');
  client.setQueryData(getMeQueryKey(), { data: me });
  readRooms.mockReset().mockResolvedValue(respond([room]));
  readFollows.mockReset().mockResolvedValue(respond([]));
  refresh.mockReset().mockResolvedValue(respond(null, 401, 3008));
  global.fetch = async (url) => {
    const { pathname } = new URL(String(url));
    if (pathname === '/api/users/me') return respond(me);
    if (pathname === '/api/users/me/organization-follows') return readFollows();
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

describe('참여한 방', () => {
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

describe('다른 화면을 보는 동안 참여한 방의 안 읽은 수', () => {
  const originalEventSource = globalThis.EventSource;
  const otherRoom = createJoinedRoom({ id: 'go', name: 'Go', unreadCount: 3 });

  afterEach(() => {
    globalThis.EventSource = originalEventSource;
  });

  const openRealtimeSidebar = async (rooms = [readRoom]) => {
    FakeEventSource.install();
    readRooms.mockResolvedValue(respond(rooms));
    const sidebar = openSidebar(<RealtimeConnection />);
    await sidebar.findByText(room.name);
    expect(FakeEventSource.active).toHaveLength(1);
    readRooms.mockClear();
    return sidebar;
  };

  const receiveRoomCount = (payload: RoomUnreadCountPayload) =>
    act(async () => FakeEventSource.active[0].receive('room-unread-count-changed', payload));

  it('다 읽은 방에 5를 받으면 요청 없이 그 방에 5가 보이고 방 메뉴에 점이 생긴다', async () => {
    // 준비
    const sidebar = await openRealtimeSidebar();
    expect(sidebar.getByRole('link', { name: 'postgresql' })).toHaveTextContent(/^postgresql$/);
    expect(sidebar.queryByTestId('unread-dot-rooms')).not.toBeInTheDocument();
    global.fetch = jest.fn(global.fetch);

    // 실행
    await receiveRoomCount({ roomId: room.id, unreadCount: 5 });

    // 확인
    const row = await sidebar.findByRole('link', { name: 'postgresql 5개 안 읽음' });
    expect(within(row).getByText('5')).toBeInTheDocument();
    expect(sidebar.getByTestId('unread-dot-rooms')).toBeInTheDocument();
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('100을 받으면 그 방에 99+가 보인다', async () => {
    // 준비
    const sidebar = await openRealtimeSidebar();

    // 실행
    await receiveRoomCount({ roomId: room.id, unreadCount: 100 });

    // 확인
    const row = await sidebar.findByRole('link', { name: 'postgresql 100개 이상 안 읽음' });
    expect(within(row).getByText('99+')).toBeInTheDocument();
    expect(readRooms).not.toHaveBeenCalled();
  });

  it('두 방을 하나씩 읽으면 해당 방의 숫자만 사라지고 마지막 방을 읽을 때 점도 사라진다', async () => {
    // 준비
    const sidebar = await openRealtimeSidebar([room, otherRoom]);
    expect(sidebar.getByRole('link', { name: 'postgresql 12개 안 읽음' })).toBeInTheDocument();
    expect(sidebar.getByTestId('unread-dot-rooms')).toBeInTheDocument();

    // 실행과 확인
    await receiveRoomCount({ roomId: room.id, unreadCount: 0 });
    expect(await sidebar.findByRole('link', { name: 'postgresql' })).toHaveTextContent(/^postgresql$/);
    expect(sidebar.getByRole('link', { name: 'Go 3개 안 읽음' })).toHaveTextContent('3');
    expect(sidebar.getByTestId('unread-dot-rooms')).toBeInTheDocument();

    await receiveRoomCount({ roomId: otherRoom.id, unreadCount: 0 });
    expect(await sidebar.findByRole('link', { name: 'Go' })).toHaveTextContent(/^Go$/);
    expect(sidebar.queryByTestId('unread-dot-rooms')).not.toBeInTheDocument();
    expect(readRooms).not.toHaveBeenCalled();
  });

  it('목록에 없는 방의 수를 받으면 참여한 방을 다시 읽어 새 방과 숫자를 보인다', async () => {
    // 준비
    const sidebar = await openRealtimeSidebar();
    expect(sidebar.queryByText(otherRoom.name)).not.toBeInTheDocument();
    readRooms.mockResolvedValue(respond([readRoom, otherRoom]));

    // 실행
    await receiveRoomCount({ roomId: otherRoom.id, unreadCount: otherRoom.unreadCount });

    // 확인
    expect(await sidebar.findByRole('link', { name: 'Go 3개 안 읽음' })).toBeInTheDocument();
    expect(readRooms).toHaveBeenCalledTimes(1);
  });

  it('조회 중에 수를 받으면 한 번 더 읽어 늦게 온 옛 응답 뒤에도 최신 수가 남는다', async () => {
    // 준비
    const sidebar = await openRealtimeSidebar();
    const pending = Promise.withResolvers<Response>();
    readRooms.mockReturnValueOnce(pending.promise).mockResolvedValue(respond([{ ...room, unreadCount: 7 }]));
    void client.refetchQueries({ queryKey: getMyRoomsQueryKey() });
    await waitFor(() => expect(readRooms).toHaveBeenCalledTimes(1));

    // 실행
    await receiveRoomCount({ roomId: room.id, unreadCount: 5 });
    await act(async () => pending.resolve(respond([readRoom])));

    // 확인
    await waitFor(() => expect(client.isFetching({ queryKey: getMyRoomsQueryKey() })).toBe(0));
    expect(readRooms).toHaveBeenCalledTimes(2);
    expect(await sidebar.findByRole('link', { name: 'postgresql 7개 안 읽음' })).toBeInTheDocument();
  });

  it('연결되면 참여한 방을 다시 읽어 끊긴 동안 바뀐 숫자와 점을 보인다', async () => {
    // 준비
    const sidebar = await openRealtimeSidebar();
    readRooms.mockResolvedValue(respond([room]));

    // 실행
    await act(async () => FakeEventSource.active[0].receive('connected', {}));

    // 확인
    expect(await sidebar.findByRole('link', { name: 'postgresql 12개 안 읽음' })).toBeInTheDocument();
    expect(sidebar.getByTestId('unread-dot-rooms')).toBeInTheDocument();
    expect(readRooms).toHaveBeenCalledTimes(1);
  });
});

const { id, name, logoUrl } = createOrganization({ name: '운영 DB 길드', logoUrl: null });
const guild = { id, name, logoUrl };
const team = { id: '0198f2a1-7c3e-7a10-9b1c-5d2e8f4a6c31', name: '개발팀', logoUrl: '/team.png' };

describe('팔로우한 조직', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it('참여한 방 아래에 응답 순서대로 이름과 첫 글자 또는 로고를 담은 조직 링크를 보인다', async () => {
    readFollows.mockResolvedValue(respond([guild, team]));

    const sidebar = openSidebar();
    const roomName = await sidebar.findByText(room.name);
    const title = await sidebar.findByText('팔로우한 조직');

    const guildLink = sidebar.getByRole('link', { name: /운영 DB 길드/ });
    const teamLink = sidebar.getByRole('link', { name: /개발팀/ });
    expect(roomName).toAppearBefore(title);
    expect(title).toAppearBefore(guildLink);
    expect(guildLink).toAppearBefore(teamLink);
    expect(guildLink).toHaveAttribute('href', `/orgs/${guild.id}`);
    expect(within(guildLink).getByText('운영 DB 길드')).toBeVisible();
    expect(within(guildLink).getByText('운')).toBeVisible();
    expect(guildLink.querySelector('img')).toBeNull();
    expect(within(teamLink).getByText(team.name)).toBeVisible();
    expect(teamLink).toHaveAttribute('href', `/orgs/${team.id}`);
    expect(decodeURIComponent(teamLink.querySelector('img')?.src ?? '')).toContain(team.logoUrl);
  });

  it('조직 주소와 일치하는 줄에만 현재 페이지를 표시한다', async () => {
    readFollows.mockResolvedValue(respond([guild, team]));
    jest.mocked(usePathname).mockReturnValue(`/orgs/${team.id}`);

    const sidebar = openSidebar();
    const current = await sidebar.findByRole('link', { name: /개발팀/ });

    expect(sidebar.getByRole('link', { name: /운영 DB 길드/ })).not.toHaveAttribute('aria-current');
    expect(sidebar.getAllByRole('link', { current: 'page' })).toEqual([current]);
  });

  it.each([
    ['목록이 비면', respond([])],
    ['첫 조회가 실패하면', respond(null, 500)],
  ] as const)('%s 조직 제목을 숨기고 참여한 방은 유지한다', async (_, response) => {
    readFollows.mockResolvedValue(response);

    const sidebar = openSidebar();
    await sidebar.findByText(room.name);
    await waitFor(() => expect(client.isFetching()).toBe(0));

    expect(sidebar.queryByText('팔로우한 조직')).not.toBeInTheDocument();
    expect(sidebar.getByText('참여한 방')).toBeVisible();
    expect(sidebar.getByRole('link', { name: /postgresql/ })).toHaveAttribute('href', `/rooms/${room.id}`);
  });

  it('로그인을 확인하는 동안과 비로그인 상태에서는 목록을 요청하지 않는다', async () => {
    client.removeQueries({ queryKey: getMeQueryKey() });
    const pending = Promise.withResolvers<Response>();
    const fetchBeforeLogin = global.fetch;
    global.fetch = (url, init) =>
      new URL(String(url)).pathname === '/api/users/me' ? pending.promise : fetchBeforeLogin(url, init);

    const sidebar = openSidebar();
    await sidebar.findByText('로그인 상태를 확인하는 중입니다.');
    expect(readFollows).not.toHaveBeenCalled();
    pending.resolve(respond(null, 401, 3008));
    await sidebar.findByRole('button', { name: '로그인' });

    expect(readFollows).not.toHaveBeenCalled();
    expect(sidebar.queryByText('팔로우한 조직')).not.toBeInTheDocument();
  });

  it.each([true, false])('계정을 바꾸면 이전 목록을 숨기고 새로 읽는다 (로그아웃 %s)', async (logout) => {
    readFollows.mockResolvedValue(respond([guild]));
    const sidebar = openSidebar();
    await sidebar.findByText(guild.name);
    const pending = Promise.withResolvers<Response>();
    readFollows.mockReturnValue(pending.promise);

    if (logout) {
      client.setQueryData(getMeQueryKey(), { data: null });
      await sidebar.findByRole('button', { name: '로그인' });
      expect(sidebar.queryByText('팔로우한 조직')).not.toBeInTheDocument();
      expect(readFollows).toHaveBeenCalledTimes(1);
    }
    client.setQueryData(getMeQueryKey(), { data: { id: 'other', name: '두리' } });
    await sidebar.findByRole('button', { name: '두리 내 프로필' });

    expect(sidebar.queryByText(guild.name)).not.toBeInTheDocument();
    expect(sidebar.queryByText('팔로우한 조직')).not.toBeInTheDocument();
    pending.resolve(respond([team]));
    expect(await sidebar.findByText(team.name)).toBeVisible();
    expect(sidebar.queryByText(guild.name)).not.toBeInTheDocument();
  });

  const openShellWithGuild = async () => {
    jest.useFakeTimers();
    readFollows.mockResolvedValue(respond([guild]));
    const { rerender } = render(createShell());
    const sidebar = within(document.getElementById('primary-sidebar')!);
    await sidebar.findByRole('link', { name: /운영 DB 길드/ });
    const moveTo = async (pathname: string) => {
      jest.mocked(usePathname).mockReturnValue(pathname);
      rerender(createShell());
      await waitFor(() => expect(client.isFetching()).toBe(0));
      await act(() => jest.advanceTimersByTimeAsync(1));
    };
    return { sidebar, moveTo };
  };

  it.each([
    { source: '조직', status: 401, result: '숨긴다' },
    { source: '조직', status: 500, result: '유지한다' },
    { source: '방', status: 401, result: '숨긴다' },
    { source: '방', status: 500, result: '유지한다' },
  ])('내 정보가 남아 있어도 $source 재조회가 $status 응답이면 조직 링크를 $result', async ({ source, status }) => {
    const { sidebar, moveTo } = await openShellWithGuild();
    const queryKey = source === '방' ? getMyRoomsQueryKey() : getMyOrganizationFollowsQueryKey();
    const failure = respond(null, status, status === 401 ? 3008 : 500);
    if (source === '방') {
      readRooms.mockResolvedValue(failure);
      await moveTo('/posts');
      expect(readFollows).toHaveBeenCalledTimes(1);
    } else {
      readFollows.mockResolvedValue(failure);
      await client.refetchQueries({ queryKey });
      await act(() => jest.advanceTimersByTimeAsync(1));
      expect(sidebar.getByText(room.name)).toBeVisible();
    }

    expect(client.getQueryState(queryKey)?.error).toMatchObject({ httpStatus: status });
    expect(client.getQueryData(getMeQueryKey())).toEqual({ data: me });
    const link = sidebar.queryByRole('link', { name: /운영 DB 길드/ });
    if (status === 401) {
      expect(link).not.toBeInTheDocument();
      expect(sidebar.queryByText('팔로우한 조직')).not.toBeInTheDocument();
    } else {
      expect(link).toHaveAttribute('href', `/orgs/${guild.id}`);
      expect(sidebar.getByText('팔로우한 조직')).toBeVisible();
    }
  });

  it.each(['갱신 실패', '무효화'])('조직 목록 %s 직후 화면을 옮기면 다시 읽는다', async (reason) => {
    const { moveTo } = await openShellWithGuild();
    const queryKey = getMyOrganizationFollowsQueryKey();
    if (reason === '갱신 실패') {
      readFollows.mockResolvedValueOnce(respond(null, 500));
      await client.invalidateQueries({ queryKey });
      expect(client.getQueryState(queryKey)?.error).toMatchObject({ httpStatus: 500 });
    } else await client.invalidateQueries({ queryKey, refetchType: 'none' });
    expect(client.getQueryState(queryKey)?.isInvalidated).toBe(true);
    readFollows.mockClear().mockResolvedValue(respond([team]));

    await moveTo('/posts');

    expect(readFollows).toHaveBeenCalledTimes(1);
    expect(screen.getByText(team.name)).toBeVisible();
    expect(screen.queryByText(guild.name)).not.toBeInTheDocument();
  });

  it.each([
    ['바로', 0],
    ['9분 59초 뒤', 599_000],
  ] as const)('목록을 읽고 %s 다른 화면에 다녀오면 조직은 다시 읽지 않는다', async (_, elapsed) => {
    const { moveTo } = await openShellWithGuild();
    readFollows.mockResolvedValue(respond([team]));

    await act(() => jest.advanceTimersByTimeAsync(elapsed));
    await moveTo('/posts');
    await moveTo('/search');

    expect(readRooms).toHaveBeenCalledTimes(3);
    expect(readFollows).toHaveBeenCalledTimes(1);
    expect(screen.getByText(guild.name)).toBeVisible();
    expect(screen.queryByText(team.name)).not.toBeInTheDocument();
  });

  it('다른 화면에서 10분 1초 뒤 돌아오면 셸을 다시 열지 않아도 바뀐 목록을 읽는다', async () => {
    const { moveTo } = await openShellWithGuild();
    await moveTo('/posts');
    readFollows.mockClear().mockResolvedValue(respond([team]));

    await act(() => jest.advanceTimersByTimeAsync(601_000));
    expect(readFollows).not.toHaveBeenCalled();
    await moveTo('/search');

    expect(await screen.findByText(team.name)).toBeVisible();
    expect(screen.queryByText(guild.name)).not.toBeInTheDocument();
    expect(readFollows).toHaveBeenCalledTimes(1);
  });

  it('목록을 읽은 직후에도 창에 돌아오면 조직을 다시 읽는다', async () => {
    readFollows.mockResolvedValue(respond([guild]));
    const sidebar = openSidebar();
    await sidebar.findByText(guild.name);
    readFollows.mockResolvedValue(respond([team]));

    fireEvent(window, new Event('visibilitychange'));

    expect(await sidebar.findByText(team.name)).toBeVisible();
    expect(sidebar.queryByText(guild.name)).not.toBeInTheDocument();
    expect(readFollows).toHaveBeenCalledTimes(2);
  });
});

describe('팔로우한 조직 갱신', () => {
  afterEach(() => {
    toast.dismiss();
  });

  // 셸이 없어도 변경 요청 뒤 같은 키의 활성 조회가 갱신되는지 확인한다.
  const observeFollows = async (before: PostOrganizationResponse[], pending?: Promise<Response>) => {
    readFollows.mockResolvedValue(respond(before));
    if (pending) readFollows.mockReturnValueOnce(pending);
    const { result } = renderHook(() => useGetMyOrganizationFollowsApi(), { wrapper: ReactQueryProvider });
    if (pending) await waitFor(() => expect(readFollows).toHaveBeenCalled());
    else await waitFor(() => expect(result.current.data?.data).toEqual(before));
    return result;
  };

  it.each(['팔로우', '팔로우 취소', '첫 조회 중 팔로우'])('%s 뒤에 목록을 다시 읽는다', async (action) => {
    const isFollowing = action === '팔로우 취소';
    const pending = action === '첫 조회 중 팔로우' ? Promise.withResolvers<Response>() : undefined;
    const follows = await observeFollows(isFollowing ? [guild] : [], pending?.promise);
    const after = isFollowing ? [] : [guild];
    const changeFollow = jest.fn(async (_method?: string) => {
      readFollows.mockResolvedValue(respond(after));
      return respond(null);
    });
    const fetchBeforeChange = global.fetch;
    global.fetch = (url, init) =>
      new URL(String(url)).pathname === `/api/organizations/${guild.id}/follow`
        ? changeFollow(init?.method)
        : fetchBeforeChange(url, init);
    render(<OrganizationFollowButton organizationId={id} organizationName={name} isFollowing={isFollowing} />, {
      wrapper: ReactQueryProvider,
    });

    fireEvent.click(screen.getByRole('button', { name: isFollowing ? '팔로잉' : '팔로우' }));

    await waitFor(() => expect(changeFollow).toHaveBeenCalledWith(isFollowing ? 'DELETE' : 'POST'));
    await waitFor(() => expect(follows.current.data?.data).toEqual(after));
    if (pending) {
      await act(async () => pending.resolve(respond([])));
      expect(follows.current.data?.data).toEqual(after);
    }
    expect(readFollows.mock.calls.length).toBeGreaterThan(1);
  });

  it.each(['이름', '로고'])('%s 수정 뒤에 목록을 다시 읽는다', async (field) => {
    const initial = { name: team.name, description: '', isAcceptingJoinRequests: true };
    const after = field === '이름' ? { ...team, name: '새 개발팀' } : { ...team, logoUrl: null };
    const follows = await observeFollows([team]);
    const fetchBeforeChange = global.fetch;
    global.fetch = async (url, init) => {
      if (new URL(String(url)).pathname !== `/api/organizations/${team.id}` || init?.method !== 'PATCH') {
        return fetchBeforeChange(url, init);
      }
      readFollows.mockResolvedValue(respond([after]));
      return respond(null);
    };
    const { result } = renderHook(() => useUpdateOrganization(team.id, initial), { wrapper: ReactQueryProvider });

    await act(() =>
      result.current.mutateAsync({
        values: { ...initial, name: after.name },
        logo: { type: field === '이름' ? 'keep' : 'remove' },
      }),
    );

    await waitFor(() => expect(follows.current.data?.data).toEqual([after]));
    expect(readFollows.mock.calls.length).toBeGreaterThan(1);
  });
});
