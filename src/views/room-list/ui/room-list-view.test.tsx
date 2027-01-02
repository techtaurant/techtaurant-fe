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

const getSearchBox = () => screen.getByRole('searchbox', { name: '이름이나 태그로 찾기' });
const typeKeyword = (keyword: string) => fireEvent.change(getSearchBox(), { target: { value: keyword } });
const advanceTime = (milliseconds: number) => act(() => jest.advanceTimersByTimeAsync(milliseconds));

const signalListEndTwice = (enterViewport: () => void) =>
  act(async () => {
    enterViewport();
    enterViewport();
  });

// 브라우저는 지켜보기를 그만둔 뒤에도 그 전에 잡은 신호를 늦게 보낼 수 있다.
const keepLateSignals = () => {
  jest.spyOn(window.IntersectionObserver.prototype, 'unobserve').mockImplementation(() => {});
  jest.spyOn(window.IntersectionObserver.prototype, 'disconnect').mockImplementation(() => {});
};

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
    jest.restoreAllMocks();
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

    await signalListEndTwice(enterViewport);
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

  it('검색칸의 이름표 "이름이나 태그로 찾기"가 화면에 보이고 검색칸의 높이는 48px이다', () => {
    renderRoomList();

    expect(screen.getByText('이름이나 태그로 찾기')).not.toHaveClass('sr-only');
    expect(getSearchBox().closest('[data-slot="input-group"]')).toHaveClass('h-12');
  });

  it('"k", "ko", "kot"를 잇달아 넣으면 멈추고 300ms 뒤 "kot"로 한 번만 찾고, 답이 올 때까지 앞 목록이 남아 있다', async () => {
    let respondToSearch = (_response: Response) => {};
    renderRoomList();
    await advanceTime(0);
    fetchMock.mockReturnValueOnce(new Promise((resolve) => (respondToSearch = resolve)));

    for (const keyword of ['k', 'ko', 'kot']) {
      typeKeyword(keyword);
      await advanceTime(299);
    }
    expect(getRequestedParams('keyword')).toEqual([null]);

    await advanceTime(1);
    expect(getRequestedParams('keyword')).toEqual([null, 'kot']);
    expect(getRoomPaths()).toEqual(ALL_ROOM_PATHS);

    respondToSearch(respondWithRooms([KOTLIN]));
    await advanceTime(0);
    expect(getRoomPaths()).toEqual(['/rooms/room-kotlin']);
  });

  it('" 100% "를 넣으면 앞뒤 공백만 떼고 "100%"를 그대로 묻는다', async () => {
    renderRoomList();
    await advanceTime(0);

    typeKeyword(' 100% ');
    await advanceTime(300);

    // 주소에 "%"를 그대로 이어 붙이면 읽는 쪽이 알아서 받아 줄 때도 있어, 보낸 글자를 직접 본다.
    expect(new URL(String(fetchMock.mock.lastCall?.[0])).search).toBe('?keyword=100%25');
  });

  it('맞는 방이 없으면 검색어와 함께 알리고, "검색 지우기"를 누르면 모든 방이 돌아오며 빈 검색칸에 포커스가 간다', async () => {
    renderRoomList();
    await advanceTime(0);
    fetchMock.mockResolvedValueOnce(respondWithRooms([]));

    typeKeyword('없는방');
    expect(await screen.findByText('‘없는방’에 맞는 방이 없어요')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '검색 지우기' }));
    await advanceTime(0);
    expect(getRoomPaths()).toEqual(ALL_ROOM_PATHS);
    expect(getSearchBox()).toHaveValue('');
    expect(getSearchBox()).toHaveFocus();
  });

  it('맞는 방이 없던 검색어를 바꾸면, 새 답이 오기 전에는 맞는 방이 없다고 하지 않는다', async () => {
    renderRoomList();
    await advanceTime(0);
    fetchMock.mockResolvedValueOnce(respondWithRooms([]));
    typeKeyword('없는방');
    expect(await screen.findByText('‘없는방’에 맞는 방이 없어요')).toBeInTheDocument();

    fetchMock.mockReturnValueOnce(new Promise(() => {}));
    typeKeyword('코틀린');
    await advanceTime(300);
    expect(getRequestedParams('keyword')).toEqual([null, '없는방', '코틀린']);
    expect(screen.queryByText(/맞는 방이 없어요/)).not.toBeInTheDocument();
  });

  it('검색어를 바꿔 앞 목록이 흐리게 남은 동안 목록의 끝에 닿아도, 옛 검색어의 다음 쪽이나 새 검색어의 첫 쪽을 더 부르지 않는다', async () => {
    fetchMock.mockResolvedValueOnce(respondWithRooms(ALL_ROOMS, 'cursor-2'));
    const { enterViewport, reachListEnd } = renderRoomList();
    await advanceTime(0);
    keepLateSignals();
    fetchMock.mockReturnValueOnce(new Promise(() => {}));
    typeKeyword('kot');
    await advanceTime(300);
    expect(getRoomPaths()).toEqual(ALL_ROOM_PATHS);

    await reachListEnd();
    await signalListEndTwice(enterViewport);
    expect(getRequestedParams('keyword')).toEqual([null, 'kot']);
    expect(getRequestedParams('cursor')).toEqual([null, null]);
  });

  it('전에 찾은 검색어로 돌아가 다시 읽는 동안 앞 목록의 끝 신호가 늦게 와도, 읽던 첫 쪽을 취소하지 않는다', async () => {
    fetchMock.mockResolvedValue(respondWithRooms(ALL_ROOMS, 'cursor-2'));
    const { enterViewport } = renderRoomList();
    await advanceTime(0);
    fetchMock.mockResolvedValueOnce(respondWithRooms([KOTLIN]));
    typeKeyword('kot');
    await advanceTime(300);
    typeKeyword('');
    await advanceTime(0);

    keepLateSignals();
    fetchMock.mockReturnValueOnce(new Promise(() => {}));
    typeKeyword('kot');
    await advanceTime(300);
    await signalListEndTwice(enterViewport);
    expect(getRequestedParams('keyword')).toEqual([null, 'kot', null, 'kot']);
    expect(getRequestedParams('cursor')).toEqual([null, null, null, null]);
    expect(fetchMock.mock.lastCall?.[1]?.signal?.aborted).toBe(false);
  });
});
