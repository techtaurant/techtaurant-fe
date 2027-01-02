import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

import { useGetRoomDetail, useGetRooms } from '@/entities/room';
import { createRoom } from '@/entities/room/testing/create-room';
import { createRoomViewerState } from '@/entities/room/testing/create-room-viewer-state';
import { getSearchSummaryQueryKey, getSearchUserListQueryKey } from '@/entities/search';
import { startGoogleLogin } from '@/entities/user';
import { RoomMembershipActions } from '@/features/room-membership/ui/room-membership-actions';
import { getGetSearchRoomsApiInfiniteQueryKey } from '@/shared/api/generated';
import { stubViewportWidth } from '@/shared/lib/stub-viewport-width';
import { toast, Toaster } from '@/shared/ui/toast';

jest.mock('@/entities/user/lib/start-google-login', () => ({ startGoogleLogin: jest.fn() }));

const ROOM = createRoom({ name: 'Kotlin', memberCount: 3 });
const STATES_PATH = '/api/rooms/me/states';
const ROOM_PATH = `/open-api/rooms/${ROOM.id}`;

const SIGNED_OUT_RESPONSE = {
  ok: false,
  status: 401,
  json: async () => ({ status: 3001 }),
  clone: () => SIGNED_OUT_RESPONSE,
} as Response;

const originalFetch = global.fetch;
const readMe = jest.fn<Promise<Response>, []>();
const readViewerState = jest.fn<Promise<Response>, []>();
const readRoomList = jest.fn<Promise<Response>, []>();
// 'POST join'처럼 메서드와 주소 끝을 받는다.
const changeRoom = jest.fn<Promise<Response>, [change: string]>();
let viewerState = createRoomViewerState();

const respondWith = (data: unknown) =>
  ({
    ok: true,
    status: 200,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ data }),
  }) as unknown as Response;
const respondWithFailure = () =>
  ({ ok: false, status: 500, json: async () => ({ status: 998, data: null, message: '실패' }) }) as unknown as Response;

const applyChange = (change: string) => {
  if (change.endsWith('join')) viewerState = { ...viewerState, isJoined: change === 'POST join' };
  if (change.endsWith('mute')) viewerState = { ...viewerState, isMuted: change === 'POST mute' };
};

// 요청을 붙잡아 두었다가 answer를 부를 때 성공이나 실패로 답한다.
const answer: Record<string, (isSuccess: boolean) => void> = {};
const holdChanges = () => {
  changeRoom.mockReset().mockImplementation(
    (change) =>
      new Promise((resolve) => {
        answer[change] = (isSuccess) => {
          if (isSuccess) applyChange(change);
          resolve(isSuccess ? respondWith(null) : respondWithFailure());
        };
      }),
  );
};

// 참여 수는 방 상세에 있어, 방 머리처럼 상세를 읽어 버튼과 함께 그린다. 방 목록도 곁에서 읽는다.
function RoomWithMemberCount() {
  useGetRooms({});
  const { data: room } = useGetRoomDetail(ROOM.id);
  if (!room) return null;

  return (
    <>
      <p>참여 {room.memberCount}명</p>
      <RoomMembershipActions roomId={room.id} />
    </>
  );
}

const renderScreen = (screenContent = <RoomMembershipActions roomId={ROOM.id} />) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      {screenContent}
      <Toaster />
    </QueryClientProvider>,
  );

const findButton = (name: string) => screen.findByRole('button', { name });
const getMuteButton = () => screen.getByRole('button', { name: '알림 끄기' });
// 참여 버튼의 글자, 알림 끄기의 눌림, 참여 수를 한 번에 읽는다.
const readScreen = () => [
  screen.getByRole('button', { name: /참여/ }).textContent,
  getMuteButton().getAttribute('aria-pressed'),
  screen.getByText(/참여 \d+명/).textContent,
];

describe('방의 참여와 알림 끄기 버튼', () => {
  beforeEach(() => {
    stubViewportWidth(1440);
    readMe.mockReset().mockResolvedValue(respondWith({ id: 'my-id' }));
    jest.mocked(startGoogleLogin).mockClear();
    viewerState = createRoomViewerState();
    readViewerState.mockReset().mockImplementation(async () => respondWith([viewerState]));
    readRoomList.mockReset().mockImplementation(async () => respondWith({ content: [ROOM], nextCursor: null }));
    changeRoom.mockReset().mockImplementation(async (change) => {
      applyChange(change);
      return respondWith(null);
    });
    global.fetch = async (url, init) => {
      const { pathname } = new URL(String(url));
      if (pathname === '/api/users/me') return readMe();
      if (pathname === STATES_PATH) return readViewerState();
      if (pathname === ROOM_PATH) return respondWith(ROOM);
      if (pathname === '/open-api/rooms') return readRoomList();
      if (pathname === `/api/rooms/${ROOM.id}/join`) return changeRoom(`${init?.method} join`);
      if (pathname === `/api/rooms/${ROOM.id}/mute`) return changeRoom(`${init?.method} mute`);
      throw new Error(`뜻밖의 요청: ${pathname}`);
    };
  });

  afterEach(() => {
    // 토스트는 화면이 사라져도 남아, 치우지 않으면 다음 테스트의 화면에 다시 뜬다.
    toast.dismiss();
    global.fetch = originalFetch;
  });

  it.each([
    { button: '참여하기', isJoined: false, countChanged: true },
    { button: '참여 중', isJoined: true, countChanged: true },
    { button: '알림 끄기', isJoined: true, countChanged: false },
  ])(
    '"$button" 성공 뒤 멤버 수가 바뀐 경우에만 전체 검색과 방 탭을 다시 읽게 한다',
    async ({ button, isJoined, countChanged }) => {
      viewerState = createRoomViewerState({ isJoined });
      const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 60_000 } } });
      const params = { keyword: ROOM.name, size: 20 };
      const summary = getSearchSummaryQueryKey(ROOM.name);
      const rooms = getGetSearchRoomsApiInfiniteQueryKey(params);
      const users = getSearchUserListQueryKey(params);
      // 검색에서 방으로 이동한 뒤라 검색 결과는 캐시에만 남아 있다.
      for (const key of [summary, rooms, users]) client.setQueryData(key, {});

      render(
        <QueryClientProvider client={client}>
          <RoomMembershipActions roomId={ROOM.id} />
        </QueryClientProvider>,
      );
      fireEvent.click(await findButton(button));
      await waitFor(() => expect(readViewerState).toHaveBeenCalledTimes(2));

      expect(client.getQueryState(summary)?.isInvalidated).toBe(countChanged);
      expect(client.getQueryState(rooms)?.isInvalidated).toBe(countChanged);
      expect(client.getQueryState(users)?.isInvalidated).toBe(false);
    },
  );

  it('참여 중인 방에서 누르면 나가고 다시 누르면 참여하며, 성공하면 방 목록을 다시 읽는다', async () => {
    renderScreen(<RoomWithMemberCount />);
    const joinedButton = await findButton('참여 중');
    expect(joinedButton).toHaveClass('border-border');

    fireEvent.click(joinedButton);

    expect(await screen.findByText('방에서 나왔어요. 대화는 계속 볼 수 있어요')).toBeInTheDocument();
    const leftButton = await findButton('참여하기');
    expect(leftButton).toHaveClass('border-border');
    expect(changeRoom.mock.calls).toEqual([['DELETE join']]);
    await waitFor(() => expect(readRoomList).toHaveBeenCalledTimes(2));

    fireEvent.click(leftButton);

    expect(await screen.findByText('방에 참여했어요')).toBeInTheDocument();
    expect(await findButton('참여 중')).toBeInTheDocument();
    expect(changeRoom.mock.calls).toEqual([['DELETE join'], ['POST join']]);
  });

  it('"알림 끄기"를 누르면 이름은 그대로이고 눌린 상태가 된다', async () => {
    renderScreen();
    const muteButton = await findButton('알림 끄기');
    expect(muteButton).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(muteButton);

    expect(await screen.findByText('이 방의 알림을 껐어요')).toBeInTheDocument();
    expect(muteButton).toHaveAccessibleName('알림 끄기');
    expect(muteButton).toHaveAttribute('aria-pressed', 'true');
    expect(changeRoom.mock.calls).toEqual([['POST mute']]);
  });

  it('참여하지 않았고 알림을 끈 방은 처음부터 "참여하기"이고 "알림 끄기"가 눌려 있다', async () => {
    viewerState = createRoomViewerState({ isJoined: false, isMuted: true });

    renderScreen();

    expect(await findButton('참여하기')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '알림 끄기' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('button', { name: '참여 중' })).not.toBeInTheDocument();
  });

  it.each([
    ['참여', { isJoined: false }, '참여하기', ['참여 중', 'false', '참여 4명'], '방에 참여하지 못했어요.'],
    ['나가기', {}, '참여 중', ['참여하기', 'false', '참여 2명'], '방에서 나가지 못했어요.'],
    ['알림 끄기', {}, '알림 끄기', ['참여 중', 'true', '참여 3명'], '알림을 끄지 못했어요.'],
    ['알림 켜기', { isMuted: true }, '알림 끄기', ['참여 중', 'false', '참여 3명'], '알림을 켜지 못했어요.'],
  ])('%s 요청은 답이 오기 전에 화면에 보이고, 실패하면 되돌리고 알린다', async (_, state, label, shown, error) => {
    viewerState = createRoomViewerState(state);
    // 실패 뒤에 내 상태를 다시 읽는 답이 오지 않아도 화면은 되돌아와야 한다.
    readViewerState.mockReturnValue(new Promise(() => {})).mockResolvedValueOnce(respondWith([viewerState]));
    holdChanges();
    renderScreen(<RoomWithMemberCount />);
    const button = await findButton(label);
    const shownBefore = readScreen();

    fireEvent.click(button);
    await waitFor(() => expect(readScreen()).toEqual(shown));
    await waitFor(() => expect(changeRoom).toHaveBeenCalled());
    await act(async () => answer[changeRoom.mock.calls[0][0]](false));

    expect(await screen.findByText(`${error} 잠시 후 다시 시도해 주세요.`)).toBeInTheDocument();
    expect(readScreen()).toEqual(shownBefore);
  });

  it.each([
    ['성공', true],
    ['실패', false],
  ])('참여와 알림 요청이 겹치면 마지막 요청이 %s한 뒤에야 내 상태를 다시 읽는다', async (_, isSuccess) => {
    holdChanges();
    renderScreen();
    fireEvent.click(await findButton('참여 중'));
    fireEvent.click(getMuteButton());
    await waitFor(() => expect(changeRoom).toHaveBeenCalledTimes(2));

    await act(async () => answer['DELETE join'](true));

    expect(await screen.findByText('방에서 나왔어요. 대화는 계속 볼 수 있어요')).toBeInTheDocument();
    // 알림 요청이 남았을 때 읽으면 옛 값이 와서 눌러 둔 버튼이 풀려 보인다.
    expect(readViewerState).toHaveBeenCalledTimes(1);
    expect(getMuteButton()).toHaveAttribute('aria-pressed', 'true');

    await act(async () => answer['POST mute'](isSuccess));

    await waitFor(() => expect(readViewerState).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(getMuteButton()).toHaveAttribute('aria-pressed', String(isSuccess)));
  });

  it.each(['참여 중', '알림 끄기'])('"%s"의 요청이 끝나기 전에 또 눌러도 요청은 하나다', async (label) => {
    changeRoom.mockReset().mockReturnValue(new Promise(() => {}));
    renderScreen();
    const button = await findButton(label);

    act(() => {
      button.click();
      button.click();
    });
    await waitFor(() => expect(changeRoom).toHaveBeenCalled());
    // 눌러서 요청이 나간다면 나갈 때까지 기다린다. 바로 세면 잘못 나간 요청을 놓친다.
    await act(async () => {
      fireEvent.click(button);
    });

    expect(changeRoom).toHaveBeenCalledTimes(1);
  });

  it('로그인하지 않았으면 내 상태를 조회하지 않고, "참여하기"를 누르면 참여 요청 없이 로그인을 시작한다', async () => {
    readMe.mockResolvedValue(SIGNED_OUT_RESPONSE);
    renderScreen();
    const joinButton = await findButton('참여하기');
    expect(screen.getByRole('button', { name: '알림 끄기' })).toHaveAttribute('aria-pressed', 'false');

    await act(async () => {
      fireEvent.click(joinButton);
    });

    expect(startGoogleLogin).toHaveBeenCalledTimes(1);
    expect(changeRoom).not.toHaveBeenCalled();
    expect(readViewerState).not.toHaveBeenCalled();
  });

  it('게스트가 탭에 돌아와 내 정보를 다시 읽는 동안에도 두 버튼과 참여하기 초점이 유지되고 누르면 로그인한다', async () => {
    readMe.mockResolvedValueOnce(SIGNED_OUT_RESPONSE).mockReturnValueOnce(new Promise(() => {}));
    const { container } = renderScreen();
    expect(container.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(2);
    const joinButton = await findButton('참여하기');
    const muteButton = getMuteButton();
    joinButton.focus();

    fireEvent(window, new Event('visibilitychange'));
    await waitFor(() => expect(readMe).toHaveBeenCalledTimes(2));

    expect(joinButton).toHaveFocus();
    expect(screen.getByRole('button', { name: '참여하기' })).toBe(joinButton);
    expect(getMuteButton()).toBe(muteButton);
    await act(async () => {
      fireEvent.click(joinButton);
      fireEvent.click(muteButton);
    });
    expect(startGoogleLogin).toHaveBeenCalledTimes(2);
    expect(changeRoom).not.toHaveBeenCalled();
    expect(readViewerState).not.toHaveBeenCalled();
  });

  it('내 상태를 읽는 동안에는 버튼 자리에 스켈레톤을 보이고 "참여하기"를 보이지 않는다', async () => {
    readViewerState.mockReset().mockReturnValue(new Promise(() => {}));

    const { container } = renderScreen();
    await waitFor(() => expect(readViewerState).toHaveBeenCalled());

    expect(container.querySelector('[data-slot="skeleton"]')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '참여하기' })).not.toBeInTheDocument();
  });
});
