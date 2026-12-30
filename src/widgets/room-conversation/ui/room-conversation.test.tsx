import { focusManager, type InfiniteData, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react';

import { refreshCachedMessages } from '@/entities/message';
import { createMessage } from '@/entities/message/testing/create-message';
import { getRoomMessagesQueryKey } from '@/entities/room';
import { createRoom } from '@/entities/room/testing/create-room';
import type { ApiResponseRoomTimelineResponse, RoomTimelineResponse } from '@/shared/api/generated';
import { stubIntersectionObserver } from '@/shared/lib/stub-intersection-observer';
import { RoomConversation } from '@/widgets/room-conversation/ui/room-conversation';

const originalFetch = global.fetch;
const request = jest.fn<Promise<Response>, Parameters<typeof fetch>>();
const room = createRoom();
const cursors = () =>
  request.mock.calls.map(([url]) => new URL(String(url), 'https://api.example.com').searchParams.get('cursor'));
const today = '2026-12-24T15:01:00Z';
const row = (content: string, createdAt = today) => ({
  type: 'MESSAGE' as const,
  createdAt,
  thread: { message: createMessage({ id: content, content, createdAt }), replies: [], directReplyCount: 0 },
});
const page = (names: string[], override: Partial<RoomTimelineResponse> = {}, status = 200) => {
  const data: RoomTimelineResponse = {
    content: names.map((name) => row(name)),
    size: names.length,
    hasPrevious: false,
    hasNext: false,
    nextCursor: names.at(-1),
    ...override,
  };
  const response = {
    ok: status === 200,
    status,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ data, status: status === 401 ? 3003 : status }),
  };
  return { ...response, clone: () => response } as unknown as Response;
};
const previous = { hasPrevious: true, previousCursor: '앞' };
const tick = () => act(() => jest.advanceTimersByTimeAsync(20));
let enterViewport: () => void;
const reachEdge = async () => {
  await act(async () => enterViewport());
  await tick();
};
const openRoom = async (...responses: Response[]) => {
  responses.forEach((response) => request.mockResolvedValueOnce(response));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <RoomConversation room={room} />
    </QueryClientProvider>,
  );
  await tick();
  return client;
};

beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2026-12-25T12:00:00+09:00') });
  global.fetch = request.mockReset().mockResolvedValue(page([], {}, 500));
  const observer = stubIntersectionObserver();
  let visible = false;
  enterViewport = () => {
    visible = true;
    observer.enterViewport();
  };
  // 등록할 때도 보임을 알려, 계속 보이는 끝을 다시 관찰하는지 확인한다.
  window.IntersectionObserver = class extends window.IntersectionObserver {
    observe(element: Element) {
      super.observe(element);
      if (visible) queueMicrotask(observer.enterViewport);
    }
  };
});
afterEach(() => {
  jest.useRealTimers();
  global.fetch = originalFetch;
});

describe('방 대화 읽기', () => {
  it('어제 둘과 오늘 하나를 오래된 순으로 보이고 날마다 한 번만 나눈다', async () => {
    // Given
    const entries = [
      { type: 'MESSAGE' as const, createdAt: today },
      row('첫째', '2026-12-24T14:58:00Z'),
      row('둘째', '2026-12-24T14:59:00Z'),
      row('셋째'),
    ];
    // When
    await openRoom(page([], { content: entries, size: entries.length }));
    // Then
    const items = screen.getAllByRole('article');
    expect(items).toHaveLength(3);
    ['첫째', '둘째', '셋째'].forEach((text, i) => expect(items[i]).toHaveTextContent(text));
    expect(screen.getAllByTestId('day-divider').map((el) => el.textContent)).toEqual(['어제', '오늘']);
  });
  it.each([200, 500])('다시 읽는 중 위에 닿으면 응답(%i)을 기다렸다가 이전 쪽을 읽는다', async (status) => {
    const client = await openRoom(page(['최근'], previous));
    let finish!: (value: Response) => void;
    request
      .mockReturnValueOnce(
        new Promise((resolve) => {
          finish = resolve;
        }),
      )
      .mockResolvedValueOnce(page(['처음']));
    await act(async () => {
      void client.invalidateQueries({ queryKey: ['messages'] });
    });
    await tick();

    await reachEdge();
    expect(cursors()).toEqual([null, null]);
    await act(async () => finish(page(['수정'], previous, status)));
    await tick();

    expect(cursors()).toEqual([null, null, '앞']);
    expect(screen.getByText(status === 200 ? '수정' : '최근')).toBeInTheDocument();
    expect(screen.getByText('처음')).toBeInTheDocument();
  });

  it('위가 계속 보이면 이전 커서마다 한 번씩 읽어 앞에 붙인다', async () => {
    await openRoom(page(['셋'], previous), page(['둘'], { ...previous, previousCursor: '처음' }), page(['하나']));
    expect(cursors()).toEqual([null]);
    await reachEdge();

    expect(cursors()).toEqual([null, '앞', '처음']);
    const items = screen.getAllByRole('article');
    expect(items).toHaveLength(3);
    ['하나', '둘', '셋'].forEach((text, i) => expect(items[i]).toHaveTextContent(text));
    expect(screen.getAllByTestId('day-divider')).toHaveLength(1);
  });

  it('이전 쪽을 못 읽으면 대화를 남기고 다시 시도를 눌러야 읽는다', async () => {
    await openRoom(page(['최근'], previous), page([], {}, 500), page(['이전']));
    await reachEdge();
    expect(screen.getByText('최근')).toBeInTheDocument();
    expect(screen.getByText('이전 대화를 불러오지 못했어요.')).toBeInTheDocument();
    expect(cursors()).toEqual([null, '앞']);
    fireEvent.click(screen.getByRole('button', { name: '다시 시도' }));
    await tick();
    expect(screen.getByText('이전')).toBeInTheDocument();
    expect(cursors()).toEqual([null, '앞', '앞']);
  });

  it('첫 조회가 500이면 빈 방 대신 오류와 다시 시도를 보인다', async () => {
    await openRoom(page([], {}, 500));
    expect(screen.getByText('대화를 불러오지 못했어요.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '다시 시도' })).toBeInTheDocument();
    expect(screen.queryByText('아직 대화가 없어요')).toBeNull();
  });
});

const returnToTab = async () => {
  await act(async () => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
  });
  await tick();
};
const cache = (client: QueryClient) =>
  client.getQueryData<InfiniteData<ApiResponseRoomTimelineResponse>>(getRoomMessagesQueryKey(room.id));

describe('방 대화 갱신', () => {
  afterEach(() => focusManager.setFocused(undefined));

  it('세 번 돌아와도 끝의 커서만 세 번 읽고 빈 쪽과 커서가 늘지 않는다', async () => {
    // Given
    const client = await openRoom(page(['최근'], previous), page(['이전']), page([]), page([]), page([]));
    await reachEdge();
    expect(cache(client)?.pages).toHaveLength(2);

    // When
    for (let i = 0; i < 3; i++) await returnToTab();

    // Then
    expect(cursors()).toEqual([null, '앞', '최근', '최근', '최근']);
    expect(cache(client)?.pages).toHaveLength(2);
    expect(cache(client)?.pageParams).toHaveLength(2);
  });

  it('뒤에 쪽이 남았으면 복귀 때 읽지 않고 아래에 닿은 뒤 이어 읽는다', async () => {
    await openRoom(page(['처음'], { hasNext: true }), page(['중간'], { hasNext: true }), page(['끝']));
    await returnToTab();
    expect(cursors()).toEqual([null]);
    await reachEdge();
    expect(cursors()).toEqual([null, '처음', '중간']);
    expect(screen.getByText('끝')).toBeInTheDocument();
  });

  it('다음 쪽이 실패하면 대화 아래에서 직접 다시 시도할 때만 같은 커서를 읽는다', async () => {
    await openRoom(page(['기존'], { hasNext: true }), page([], {}, 500), page(['이어진 대화']));
    await reachEdge();
    await returnToTab();

    expect(cursors()).toEqual([null, '기존']);
    const message = screen.getByText('기존');
    const error = screen.queryByText('다음 대화를 불러오지 못했어요.');
    expect(error).toBeInTheDocument();
    expect(message.compareDocumentPosition(error!)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    fireEvent.click(screen.getByRole('button', { name: '다시 시도' }));
    await tick();

    expect(cursors()).toEqual([null, '기존', '기존']);
    expect(screen.getByText('기존')).toBeInTheDocument();
    expect(screen.getByText('이어진 대화')).toBeInTheDocument();
    expect(screen.queryByText('다음 대화를 불러오지 못했어요.')).toBeNull();
  });

  it('무효화와 이전 쪽 읽기가 끝나도 보이는 아래에서 실패한 커서를 자동으로 읽지 않는다', async () => {
    const client = await openRoom(
      page(['기존'], { hasNext: true, nextCursor: '뒤' }),
      page([], {}, 500),
      page(['수정'], { ...previous, hasNext: true, nextCursor: '뒤' }),
      page(['이전']),
      page(['다음']),
    );
    await reachEdge();
    expect(cursors()).toEqual([null, '뒤']);

    await act(async () => client.invalidateQueries({ queryKey: ['messages'] }));
    await tick();
    await returnToTab();

    expect(cursors()).toEqual([null, '뒤', null, '앞']);
    expect(screen.getByText('이전')).toBeInTheDocument();
    expect(screen.getByText('수정')).toBeInTheDocument();
    expect(screen.getByText('다음 대화를 불러오지 못했어요.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '다시 시도' }));
    await tick();
    expect(cursors()).toEqual([null, '뒤', null, '앞', '뒤']);
    expect(screen.getByText('다음')).toBeInTheDocument();
  });

  it('실패한 커서가 마지막이 되어도 복귀 때 건너뛰고 새 커서가 오면 자동으로 이어 읽는다', async () => {
    const client = await openRoom(
      page(['기존'], { hasNext: true }),
      page([], {}, 500),
      page(['기존']),
      page(['수정'], { hasNext: true }),
      page(['끝']),
    );
    await reachEdge();
    await act(async () => client.invalidateQueries({ queryKey: ['messages'] }));
    await tick();
    await returnToTab();
    expect(cursors()).toEqual([null, '기존', null]);

    await act(async () => client.invalidateQueries({ queryKey: ['messages'] }));
    await tick();

    expect(cursors()).toEqual([null, '기존', null, null, '수정']);
    expect(screen.getByText('끝')).toBeInTheDocument();
    expect(screen.queryByText('다음 대화를 불러오지 못했어요.')).toBeNull();
  });

  it.each([false, true])(
    '무효화 뒤 연속된 빈 쪽과 커서를 끝 표시까지 남기고 줄인다 (첫 쪽 hasNext=%s)',
    async (hasNext) => {
      const client = await openRoom(
        page(['하나']),
        page(['둘']),
        page(['셋']),
        page(['넷']),
        page(hasNext ? ['수정'] : [], { hasNext, nextCursor: '뒤' }),
        page([], { nextCursor: '빈1' }),
        page([], { nextCursor: '빈2' }),
        page([]),
      );
      for (let i = 0; i < 3; i++) await returnToTab();
      expect(cache(client)?.pages).toHaveLength(4);

      await act(async () => client.invalidateQueries({ queryKey: ['messages'] }));
      await tick();

      expect(cursors()).toEqual([null, '하나', '둘', '셋', null, '뒤', '빈1', '빈2']);
      expect(cache(client)?.pages.map((p) => p.data?.nextCursor)).toEqual(hasNext ? ['뒤', '빈1'] : ['뒤']);
      expect(cache(client)?.pageParams).toEqual(hasNext ? [undefined, '뒤'] : [undefined]);
    },
  );

  it('빈 방에 돌아오면 첫 쪽을 다시 읽어 새 메시지를 보인다', async () => {
    await openRoom(page([]), page(['첫 대화']));
    expect(screen.getByText('아직 대화가 없어요')).toBeInTheDocument();
    expect(screen.getByText('#Kotlin 태그가 붙은 글과 링크, 메시지가 올라오면 여기에 모여요.')).toBeInTheDocument();
    await returnToTab();
    expect(cursors()).toEqual([null, null]);
    expect(screen.getByText('첫 대화')).toBeInTheDocument();
  });

  it('끝까지 읽고 돌아오면 로그인 만료를 갱신해 같은 커서로 새 메시지만 읽는다', async () => {
    await openRoom(page(['이전']), page([], {}, 401), page([]), page(['새 대화']));
    await returnToTab();
    expect(cursors()).toEqual([null, '이전', null, '이전']);
    expect(String(request.mock.calls[2][0])).toMatch(/\/open-api\/auth\/refresh$/);
    expect(screen.getByText('이전')).toBeInTheDocument();
    expect(screen.getByText('새 대화')).toBeInTheDocument();
  });

  it('이전 쪽 오류 뒤 창에 돌아오면 새 메시지를 보여도 이전 쪽은 다시 시도할 때까지 읽지 않는다', async () => {
    await openRoom(page(['최근'], previous), page([], {}, 500), page(['추가']), page(['처음']));
    await reachEdge();
    expect(screen.getByText('이전 대화를 불러오지 못했어요.')).toBeInTheDocument();

    await returnToTab();

    expect(cursors()).toEqual([null, '앞', '최근']);
    expect(screen.getByText('추가')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '다시 시도' }));
    await tick();
    expect(cursors()).toEqual([null, '앞', '최근', '앞']);
    expect(screen.getByText('처음')).toBeInTheDocument();
  });

  it('창에 돌아와 받은 빈 쪽을 빼도 무효화로 바뀐 본문은 남는다', async () => {
    const client = await openRoom(page(['기존']), page(['새 글']), page(['수정']), page([]));
    await returnToTab();
    expect(screen.getByText('새 글')).toBeInTheDocument();

    await act(async () => client.invalidateQueries({ queryKey: ['messages'] }));
    await tick();

    expect(cursors()).toEqual([null, '기존', null, '수정']);
    expect(screen.getByText('수정')).toBeInTheDocument();
    expect(screen.queryByText('새 글')).toBeNull();
    expect(cache(client)?.pageParams).toHaveLength(1);
    expect(cache(client)?.pages).toHaveLength(1);
  });

  it('차단 뒤와 삭제·수정 뒤에는 앞에 붙인 쪽부터 모두 다시 읽는다', async () => {
    const client = await openRoom(
      page(['삭제 전', '수정 전'], previous),
      page(['차단 전', '유지']),
      page(['유지'], { hasNext: true }),
      page(['삭제 전', '수정 전']),
      page(['유지'], { hasNext: true }),
      page(['수정 후']),
    );
    await reachEdge();

    await act(async () => refreshCachedMessages(client, createMessage().author.id));
    await tick();
    expect(screen.queryByText('차단 전')).toBeNull();
    expect(screen.getByText('삭제 전')).toBeInTheDocument();
    await act(async () => client.invalidateQueries({ queryKey: ['messages'] }));
    await tick();

    expect(cursors()).toEqual([null, '앞', '앞', '유지', '앞', '유지']);
    expect(screen.getByText('유지')).toBeInTheDocument();
    expect(screen.queryByText('삭제 전')).toBeNull();
    expect(screen.queryByText('수정 전')).toBeNull();
    expect(screen.getByText('수정 후')).toBeInTheDocument();
  });

  it.each([200, 500])('다시 읽는 중 아래에 닿고 창에 돌아와도 응답(%i) 뒤에 한 번만 이어 읽는다', async (status) => {
    const client = await openRoom(page(['첫'], { hasNext: true }));
    let finish!: (value: Response) => void;
    request
      .mockReturnValueOnce(
        new Promise((resolve) => {
          finish = resolve;
        }),
      )
      .mockResolvedValueOnce(page([]));
    await act(async () => {
      void client.invalidateQueries({ queryKey: ['messages'] });
    });
    await tick();

    await reachEdge();
    await returnToTab();
    expect(cursors()).toEqual([null, null]);
    await act(async () => finish(page(['첫'], { hasNext: true }, status)));
    await tick();

    expect(cursors()).toEqual([null, null, '첫']);
    expect(cache(client)?.pages.at(-1)?.data?.hasNext).toBe(false);
    expect(cache(client)?.pages).toHaveLength(2);
  });
});
