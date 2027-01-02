import { focusManager, type InfiniteData, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { Profiler } from 'react';

import { refreshCachedMessages } from '@/entities/message';
import { BLOCK_TARGET, MASKED_REPLY_TEXT } from '@/entities/message/testing/blockable-conversation';
import { createMessage } from '@/entities/message/testing/create-message';
import { getRoomMessagesQueryKey } from '@/entities/room';
import { createRoom } from '@/entities/room/testing/create-room';
import { getMeQueryKey, useGetMe } from '@/entities/user';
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

// 앱 셸처럼 방이 보는 내 정보 조회를 활성화한다.
function ShellReader() {
  useGetMe();
  return null;
}

describe('펼친 방 대화 갱신', () => {
  afterEach(() => focusManager.setFocused(undefined));

  const post = { id: 'post', title: '이전 제목', contentPreview: '', coauthors: [], readingMinutes: 1 };
  const message = createMessage({ kind: 'POST', content: '', replyCount: 3, post });
  const renderPost = async ({ masked = false, depth = 1, guest = false } = {}) => {
    const parent = createMessage({
      kind: 'REPLY',
      id: 'parent',
      content: '상위 답글',
      replyCount: 3,
      parentMessageId: message.id,
      rootMessageId: message.id,
    });
    const server = { title: post.title, text: '이전 답글', reads: 0, masked, guest };
    const gates: { room?: Promise<void>; replies?: Promise<void>; me?: Promise<void> } = {};
    const roomReads: (string | null)[] = [];
    // 마지막 화면만 보면 캐시를 잠깐 그렸다가 지우는 경우를 놓친다.
    const frames: string[] = [];
    const capture = () => {
      frames.push(document.body.innerHTML);
    };
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 60000 } } });
    const login = (id: string) => client.setQueryData(getMeQueryKey(), { data: { id } });
    if (!guest) login('reader');
    request.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/api/users/me')) {
        await gates.me;
        if (server.guest) return page([], {}, 401);
        return { ...page([]), json: async () => ({ status: 200, data: { id: 'reader' } }) };
      }
      if (url.endsWith('/auth/refresh')) return page([], {}, 401);
      if (url.endsWith('/view-logs')) return page([]);
      const content = ['하나째', '둘째', server.text].map((text, index) =>
        createMessage({
          kind: 'REPLY',
          id: 'reply-' + index,
          content: server.masked ? '' : text,
          author: server.masked ? message.author : BLOCK_TARGET,
          isBanned: server.masked,
          parentMessageId: depth === 1 ? message.id : parent.id,
          rootMessageId: message.id,
        }),
      );
      if (url.includes('/replies')) {
        await gates.replies;
        server.reads++;
        if (!server.title) return page([], {}, 404);
        const data = { content, size: 3, hasNext: false, nextCursor: null };
        return { ...page([]), json: async () => ({ status: 200, data }) };
      }
      const cursor = new URL(url).searchParams.get('cursor');
      roomReads.push(cursor);
      await gates.room;
      if (cursor === '앞') return page(['이전 쪽 대화']);
      const root = { ...message, replyCount: depth === 1 ? 3 : 4, post: { ...post, title: server.title } };
      const replies = content.slice(0, 2);
      if (depth === 2) replies.unshift(parent);
      const thread = { message: root, replies, directReplyCount: depth === 1 ? 3 : 1 };
      const history = guest ? previous : {};
      return server.title ? page([], { ...history, content: [{ ...row('글'), thread }], size: 1 }) : page([]);
    });
    const view = ({ showRoom = true, anotherReader = false } = {}) => (
      <QueryClientProvider client={client}>
        <ShellReader />
        {anotherReader && <ShellReader />}
        <Profiler id="room" onRender={capture}>
          {showRoom && <RoomConversation room={room} />}
        </Profiler>
      </QueryClientProvider>
    );
    const { rerender } = render(view());
    await tick();
    expect(screen.getByText(post.title)).toBeInTheDocument();
    return { client, login, server, gates, frames, capture, roomReads, view, rerender };
  };

  const openPost = async (options: { masked?: boolean; depth?: number; guest?: boolean } = {}) => {
    const rendered = await renderPost(options);
    fireEvent.click(screen.getByRole('button', { name: '답글 1개 더 보기' }));
    await tick();
    if (options.masked) expect(screen.getAllByText(MASKED_REPLY_TEXT)).toHaveLength(3);
    else expect(screen.getByText('이전 답글')).toBeInTheDocument();
    return rendered;
  };

  const viewport = () => screen.getByRole('region', { name: '#' + room.name + ' 대화' });

  it.each([
    { scrolled: false, result: '버튼 위치를 유지한다' },
    { scrolled: true, result: '사용자가 옮긴 스크롤 위치를 유지한다' },
  ])('답글을 다 읽으면 $result', async ({ scrolled }) => {
    // Given
    const { gates } = await renderPost();
    const pending = Promise.withResolvers<void>();
    gates.replies = pending.promise;
    const area = viewport();
    area.scrollTop = 300;
    const button = screen.getByRole('button', { name: '답글 1개 더 보기' });
    // 답글 한 줄이 버튼 위에 붙으면 문서 안에서 버튼이 80px 아래로 밀린다.
    jest.spyOn(button, 'getBoundingClientRect').mockImplementation(() => {
      const extra = button.getAttribute('aria-expanded') === 'true' ? 80 : 0;
      return new DOMRect(0, 500 + extra - area.scrollTop, 120, 32);
    });
    const top = button.getBoundingClientRect().top;
    // When
    fireEvent.click(button);
    await tick();
    expect(button).toHaveAttribute('aria-expanded', 'false');
    if (scrolled) {
      area.scrollTop = 160;
      fireEvent.scroll(area);
      await tick();
      expect(area.scrollTop).toBe(160);
    }
    await act(async () => pending.resolve());
    await tick();
    // 답글을 그린 뒤 다음 프레임의 위치 보정까지 기다린다.
    await tick();
    // Then
    expect(screen.getByText('이전 답글')).toBeInTheDocument();
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(area.scrollTop).toBe(scrolled ? 160 : 380);
    if (!scrolled) expect(button.getBoundingClientRect().top).toBe(top);
  });

  it('게스트가 탭에 돌아와 내 정보를 다시 읽는 동안과 401 뒤에도 이전 쪽과 펼친 답글을 유지한다', async () => {
    // Given
    const { client, gates, roomReads, server } = await openPost({ guest: true });
    await reachEdge();
    const me = () => client.getQueryState(getMeQueryKey());
    expect(me()).toMatchObject({ data: undefined, error: { httpStatus: 401 } });
    const area = viewport();
    const snapshot = () => ({
      sameArea: screen.queryByRole('region', { name: '#' + room.name + ' 대화' }) === area,
      older: !!screen.queryByText('이전 쪽 대화'),
      expanded: !!screen.queryByRole('button', { name: '답글 접기', expanded: true }),
      reply: !!screen.queryByText('이전 답글'),
      pages: [...roomReads],
      replyReads: server.reads,
    });
    const before = snapshot();
    expect(before).toEqual({
      sameArea: true,
      older: true,
      expanded: true,
      reply: true,
      pages: [null, '앞'],
      replyReads: 1,
    });
    // When
    const pending = Promise.withResolvers<void>();
    gates.me = pending.promise;
    await returnToTab();
    expect(me()).toMatchObject({ status: 'pending', fetchStatus: 'fetching', data: undefined });
    const waiting = snapshot();
    await act(async () => pending.resolve());
    await tick();
    // Then
    expect(me()).toMatchObject({ error: { httpStatus: 401 }, fetchStatus: 'idle' });
    expect({ waiting, settled: snapshot() }).toEqual({ waiting: before, settled: before });
  });

  it('다른 화면에서 게스트의 내 정보를 다시 읽는 중 방에 재진입해도 이전 쪽을 다시 요청하지 않는다', async () => {
    // Given
    const { client, gates, roomReads, view, rerender } = await renderPost({ guest: true });
    await reachEdge();
    expect(screen.getByText('이전 쪽 대화')).toBeInTheDocument();
    expect(client.getQueryState(getMeQueryKey())?.error).toMatchObject({ httpStatus: 401 });
    const pending = Promise.withResolvers<void>();
    gates.me = pending.promise;
    // When
    rerender(view({ showRoom: false, anotherReader: true }));
    await tick();
    expect(client.getQueryState(getMeQueryKey())?.status).toBe('pending');
    rerender(view({ anotherReader: true }));
    await tick();
    const waiting = !!screen.queryByText('이전 쪽 대화');
    await act(async () => pending.resolve());
    await tick();
    // Then
    expect(client.getQueryState(getMeQueryKey())?.error).toMatchObject({ httpStatus: 401 });
    expect({ waiting, settled: !!screen.queryByText('이전 쪽 대화'), roomReads }).toEqual({
      waiting: true,
      settled: true,
      roomReads: [null, '앞'],
    });
  });

  it.each(['삭제', '비공개 전환', '수정'])('글 %s 뒤 카드와 펼친 답글을 다시 읽는다', async (action) => {
    // Given
    const { client, server } = await openPost();
    server.title = action === '수정' ? '새 제목' : '';
    server.text = '새로 읽은 답글';
    // When
    await act(() => refreshCachedMessages(client));
    await tick();
    // Then
    expect(server.reads).toBe(2);
    expect(screen.queryByText(post.title)).toBeNull();
    expect(screen.queryByText('이전 답글')).toBeNull();
    if (action === '수정') {
      expect(screen.getByText('새 제목')).toBeInTheDocument();
      expect(screen.getByText('새로 읽은 답글')).toBeInTheDocument();
    } else expect(screen.queryByRole('article')).toBeNull();
  });

  it('비공개였던 글을 다시 공개하면 방과 답글에서 공개 전 캐시를 쓰지 않는다', async () => {
    // Given
    const { client, server } = await openPost();
    server.title = '';
    await act(() => refreshCachedMessages(client));
    await tick();
    expect(screen.queryByRole('article')).toBeNull();
    // When
    server.title = '다시 공개한 글';
    server.text = '다시 공개한 답글';
    await act(() => refreshCachedMessages(client));
    await tick();
    // Then
    expect(screen.getByText(server.title)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '답글 1개 더 보기' }));
    expect(screen.queryByText('이전 답글')).toBeNull();
    await tick();
    expect(screen.getByText(server.text)).toBeInTheDocument();
  });

  it('차단과 해제 뒤 미리보기와 펼친 답글에 같은 가림 상태를 적용한다', async () => {
    // Given
    const { client, server } = await openPost();
    // When
    server.masked = true;
    await act(() => refreshCachedMessages(client, BLOCK_TARGET.id));
    await tick();
    // Then
    expect(screen.getAllByText(MASKED_REPLY_TEXT)).toHaveLength(3);
    for (const trace of [BLOCK_TARGET.id, BLOCK_TARGET.name, BLOCK_TARGET.handle, '하나째', '둘째', '이전 답글']) {
      expect(document.body.innerHTML).not.toContain(trace);
    }
    server.masked = false;
    server.text = '해제 후 답글';
    await act(() => refreshCachedMessages(client));
    await tick();
    expect(screen.queryByText(MASKED_REPLY_TEXT)).toBeNull();
    expect(screen.getByText('하나째')).toBeInTheDocument();
    expect(screen.getByText(server.text)).toBeInTheDocument();
  });

  const states = ['둘 다 차단 안 함', '다음 사람만 차단', '앞 사람만 차단', '로그아웃', '게스트 로그인'];
  const switches = states.flatMap((state) => [1, 2].map((depth) => ({ state, depth })));
  it.each(switches)(
    '같은 방에서 계정 전환 후 앞 사람의 $depth단 답글이나 차단 표시가 잠깐도 남지 않는다 ($state)',
    async ({ state, depth }) => {
      // Given
      const wasMasked = state === '앞 사람만 차단';
      const guest = state === '게스트 로그인';
      const options = { masked: wasMasked, depth, guest };
      const { client, login, server, gates, frames, capture } = await openPost(options);
      if (guest) expect(client.getQueryState(getMeQueryKey())?.error).toMatchObject({ httpStatus: 401 });
      const timeline = Promise.withResolvers<void>();
      const replies = Promise.withResolvers<void>();
      gates.room = timeline.promise;
      gates.replies = replies.promise;
      server.masked = state === '다음 사람만 차단';
      server.text = '새 계정의 답글';
      // When
      frames.length = 0;
      if (guest || state === '로그아웃') {
        server.guest = !guest;
        server.title = '전환 후 제목';
        await act(() => client.refetchQueries({ queryKey: getMeQueryKey() }));
        const me = client.getQueryState(getMeQueryKey());
        if (guest) expect(me?.data).toMatchObject({ data: { id: 'reader' } });
        else expect(me?.error).toMatchObject({ httpStatus: 401 });
      } else act(() => void login('other'));
      await tick();
      capture();
      await act(async () => timeline.resolve());
      await tick();
      const button = screen.queryByRole('button', { name: '답글 1개 더 보기' });
      if (button) fireEvent.click(button);
      await tick();
      capture();
      await act(async () => replies.resolve());
      await tick();
      // Then
      const old = wasMasked ? [MASKED_REPLY_TEXT] : ['이전 답글'];
      if (guest || state === '로그아웃') {
        old.push(post.title);
        expect(screen.getByText(server.title)).toBeInTheDocument();
      }
      if (server.masked) old.push('하나째', '둘째', BLOCK_TARGET.id, BLOCK_TARGET.name, BLOCK_TARGET.handle);
      expect(old.filter((trace) => frames.some((frame) => frame.includes(trace)))).toEqual([]);
      if (server.masked) expect(screen.getAllByText(MASKED_REPLY_TEXT)).toHaveLength(3);
      else {
        expect(screen.getByText('하나째')).toBeInTheDocument();
        expect(screen.getByText('새 계정의 답글')).toBeInTheDocument();
      }
    },
  );
});
