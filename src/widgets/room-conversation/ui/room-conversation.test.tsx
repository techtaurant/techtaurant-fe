import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react';

import { createMessage } from '@/entities/message/testing/create-message';
import { createRoom } from '@/entities/room/testing/create-room';
import type { RoomTimelineResponse } from '@/shared/api/generated';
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
