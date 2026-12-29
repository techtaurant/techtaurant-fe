import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react';

import { createRoom } from '@/entities/room/testing/create-room';
import type { RoomResponse } from '@/shared/api/generated';
import { stubIntersectionObserver } from '@/shared/lib/stub-intersection-observer';
import { RoomListView } from '@/views/room-list/ui/room-list-view';

const KOTLIN = createRoom({ id: 'room-kotlin', name: 'Kotlin', memberCount: 1284 });
// 참여자 수도 이름도 차례대로가 아니어서, 화면이 스스로 줄을 세우면 순서가 달라진다.
const ALL_ROOMS = [
  KOTLIN,
  createRoom({ id: 'room-react', name: 'React', memberCount: 7 }),
  createRoom({ id: 'room-backend', name: '백엔드', memberCount: 52 }),
];
const GUIDE = '방은 글의 태그로 만들어져요. 글에 새 태그를 붙이면 새 방이 생겨요.';
const LOAD_ERROR = '방 목록을 불러오지 못했어요.';

const originalFetch = global.fetch;
const fetchMock = jest.fn<Promise<Response>, Parameters<typeof fetch>>();

const getRequestedParams = (name: string) =>
  fetchMock.mock.calls.map(([url]) => new URL(String(url)).searchParams.get(name));

const respondWithRooms = (rooms: RoomResponse[], nextCursor: string | null = null) =>
  ({
    ok: true,
    status: 200,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ data: { content: rooms, nextCursor, hasNext: nextCursor !== null, size: 20 } }),
  }) as unknown as Response;

const respondWithFailure = () =>
  ({ ok: false, status: 500, json: async () => ({ status: 998, data: null, message: '실패' }) }) as unknown as Response;

const renderRoomList = () => {
  const { enterViewport } = stubIntersectionObserver();
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <RoomListView />
    </QueryClientProvider>,
  );
  return { enterViewport, reachListEnd: () => act(async () => enterViewport()) };
};

const advanceTime = (milliseconds: number) => act(() => jest.advanceTimersByTimeAsync(milliseconds));

const getRoomPaths = () =>
  within(screen.getByRole('navigation', { name: '모든 방' }))
    .getAllByRole('link')
    .map((link) => link.getAttribute('href'));
const ALL_ROOM_PATHS = ['/rooms/room-kotlin', '/rooms/room-react', '/rooms/room-backend'];

describe('방 목록 화면', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    fetchMock.mockReset().mockResolvedValue(respondWithRooms(ALL_ROOMS));
    global.fetch = fetchMock;
  });

  afterEach(() => {
    jest.useRealTimers();
    global.fetch = originalFetch;
  });

  it('"모든 방"에 받은 순서대로 방으로 가는 링크가 있고, 줄마다 #이름과 천 단위로 끊은 참여자 수가 있다', async () => {
    renderRoomList();
    await advanceTime(0);

    expect(getRoomPaths()).toEqual(ALL_ROOM_PATHS);
    const [firstRoomLink] = screen.getAllByRole('link');
    expect(within(firstRoomLink).getByText('#Kotlin')).toBeInTheDocument();
    expect(within(firstRoomLink).getByText('참여 1,284명')).toBeInTheDocument();
  });

  it('방이 하나도 없으면 "아직 방이 없어요"와 방이 생기는 방법을 함께 알린다', async () => {
    fetchMock.mockResolvedValue(respondWithRooms([]));
    renderRoomList();
    await advanceTime(0);

    expect(screen.getByText('아직 방이 없어요')).toBeInTheDocument();
    expect(screen.getByText(GUIDE)).toBeInTheDocument();
  });

  it('첫 조회가 실패하면 빈 상태 대신 실패했다고 알리고, "다시 시도"를 누르면 다시 읽는다', async () => {
    fetchMock.mockResolvedValueOnce(respondWithFailure());
    renderRoomList();
    await advanceTime(0);

    expect(screen.getByText(LOAD_ERROR)).toBeInTheDocument();
    expect(screen.queryByText(/방이 없어요/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '다시 시도' }));
    await advanceTime(0);
    expect(getRoomPaths()).toEqual(ALL_ROOM_PATHS);
  });

  it('안내문은 다음 쪽이 남아 있는 동안 없다가, 목록의 끝에 닿아 마지막 쪽까지 읽으면 보인다', async () => {
    fetchMock.mockResolvedValueOnce(respondWithRooms([KOTLIN], 'cursor-2'));
    fetchMock.mockResolvedValueOnce(respondWithRooms(ALL_ROOMS.slice(1)));
    const { reachListEnd } = renderRoomList();
    await advanceTime(0);
    expect(getRoomPaths()).toEqual(['/rooms/room-kotlin']);
    expect(screen.queryByText(GUIDE)).not.toBeInTheDocument();

    await reachListEnd();
    await advanceTime(0);
    expect(getRoomPaths()).toEqual(ALL_ROOM_PATHS);
    expect(screen.getByText(GUIDE)).toBeInTheDocument();
    expect(getRequestedParams('cursor')).toEqual([null, 'cursor-2']);
  });

  it('화면이 다시 그려지기 전에 목록의 끝에 연달아 닿아도 다음 쪽을 한 번만 읽는다', async () => {
    fetchMock.mockResolvedValueOnce(respondWithRooms([KOTLIN], 'cursor-2'));
    fetchMock.mockResolvedValueOnce(respondWithRooms(ALL_ROOMS.slice(1)));
    const { enterViewport } = renderRoomList();
    await advanceTime(0);

    await act(async () => {
      enterViewport();
      enterViewport();
    });
    await advanceTime(0);
    expect(getRequestedParams('cursor')).toEqual([null, 'cursor-2']);
    expect(getRoomPaths()).toEqual(ALL_ROOM_PATHS);
  });

  it('다음 쪽을 읽지 못하면 앞의 방을 남기고, "다시 시도"를 누를 때만 한 번 더 읽어 이어서 보인다', async () => {
    fetchMock.mockResolvedValueOnce(respondWithRooms([KOTLIN], 'cursor-2'));
    fetchMock.mockResolvedValueOnce(respondWithFailure());
    fetchMock.mockResolvedValueOnce(respondWithRooms(ALL_ROOMS.slice(1)));
    const { reachListEnd } = renderRoomList();
    await advanceTime(0);

    await reachListEnd();
    await advanceTime(0);
    expect(getRoomPaths()).toEqual(['/rooms/room-kotlin']);

    await reachListEnd();
    await advanceTime(0);
    expect(getRequestedParams('cursor')).toEqual([null, 'cursor-2']);

    fireEvent.click(screen.getByRole('button', { name: '다시 시도' }));
    await advanceTime(0);
    expect(getRoomPaths()).toEqual(ALL_ROOM_PATHS);
    expect(getRequestedParams('cursor')).toEqual([null, 'cursor-2', 'cursor-2']);
  });
});
