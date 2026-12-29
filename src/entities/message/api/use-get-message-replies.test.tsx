import { act, renderHook, waitFor } from '@testing-library/react';

import { getMessagesQueryKey, useGetMessageReplies } from '@/entities/message/api/use-get-message-replies';
import { createMessage } from '@/entities/message/testing/create-message';
import { getQueryClient, ReactQueryProvider } from '@/shared/api/react-query-provider';

const ROOT_MESSAGE_ID = '0199d3c4-7a10-7c3e-9f52-3b8e6a1d4c01';
const MESSAGE_ID = '0199d3c4-7a10-7c3e-9f52-3b8e6a1d4c02';
const OTHER_MESSAGE_ID = '0199d3c4-7a10-7c3e-9f52-3b8e6a1d4c03';
const FIRST_PAGE_CURSOR = '0199d3c4-7a10-7c3e-9f52-3b8e6a1d4c12';

// 시각이나 id로 다시 줄 세우면 드러나도록 받은 순서와 어긋나게 둔다.
const FIRST_PAGE = {
  content: [
    createMessage({ id: 'reply-4', createdAt: '2026-12-25T04:00:00Z' }),
    createMessage({ id: 'reply-1', createdAt: '2026-12-25T01:00:00Z' }),
  ],
  nextCursor: FIRST_PAGE_CURSOR,
};
const LAST_PAGE = {
  content: [
    createMessage({ id: 'reply-3', createdAt: '2026-12-25T03:00:00Z' }),
    createMessage({ id: 'reply-2', createdAt: '2026-12-25T02:00:00Z' }),
  ],
  nextCursor: null,
};

const createResponse = (data: unknown) =>
  ({
    ok: true,
    status: 200,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ status: 200, message: '', data }),
  }) as Response;

const fetchMock = jest.fn(async (input: Parameters<typeof fetch>[0]) => {
  const cursor = new URL(String(input)).searchParams.get('cursor');

  return createResponse(cursor ? LAST_PAGE : FIRST_PAGE);
});

const getRequestedUrls = () => fetchMock.mock.calls.map(([input]) => new URL(String(input)));

describe('메시지의 답글 조회', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    global.fetch = fetchMock;
  });

  afterEach(() => {
    global.fetch = originalFetch;
    getQueryClient().clear();
  });

  it('읽기 시작하면 답글 두 쪽이 서버가 준 순서대로 한 목록이 되고, 그 대화의 조회로 함께 찾을 수 있다', async () => {
    const { result, rerender } = renderHook(
      ({ enabled }) =>
        useGetMessageReplies({ enabled, messageId: MESSAGE_ID, rootMessageId: ROOT_MESSAGE_ID, size: 2 }),
      { initialProps: { enabled: false }, wrapper: ReactQueryProvider },
    );
    expect(fetchMock).not.toHaveBeenCalled();

    rerender({ enabled: true });

    await waitFor(() => expect(result.current.data?.map(({ id }) => id)).toEqual(['reply-4', 'reply-1']));
    expect(result.current.hasNextPage).toBe(true);

    await act(() => result.current.fetchNextPage());

    await waitFor(() =>
      expect(result.current.data?.map(({ id }) => id)).toEqual(['reply-4', 'reply-1', 'reply-3', 'reply-2']),
    );
    expect(result.current.hasNextPage).toBe(false);
    const [firstUrl, secondUrl] = getRequestedUrls();
    expect(firstUrl.pathname).toBe(`/open-api/messages/${MESSAGE_ID}/replies`);
    expect(firstUrl.searchParams.get('size')).toBe('2');
    expect(firstUrl.searchParams.has('cursor')).toBe(false);
    expect(secondUrl.searchParams.get('cursor')).toBe(FIRST_PAGE_CURSOR);
    const conversationQueryKey = [...getMessagesQueryKey(), 'replies', ROOT_MESSAGE_ID];
    expect(getQueryClient().getQueriesData({ queryKey: conversationQueryKey })).toHaveLength(1);
  });

  it('같은 대화의 다른 메시지로 바꾸면 앞 메시지의 답글이 아니라 그 메시지의 답글이 나온다', async () => {
    global.fetch = jest.fn(async (input: Parameters<typeof fetch>[0]) => {
      const requestedMessageId = new URL(String(input)).pathname.split('/').at(-2);

      return createResponse({ content: [createMessage({ id: `${requestedMessageId}의 답글` })], nextCursor: null });
    });
    const { result, rerender } = renderHook(
      ({ messageId }) => useGetMessageReplies({ messageId, rootMessageId: ROOT_MESSAGE_ID }),
      { initialProps: { messageId: MESSAGE_ID }, wrapper: ReactQueryProvider },
    );
    await waitFor(() => expect(result.current.data?.map(({ id }) => id)).toEqual([`${MESSAGE_ID}의 답글`]));

    rerender({ messageId: OTHER_MESSAGE_ID });

    expect(result.current.data).toBeUndefined();
    await waitFor(() => expect(result.current.data?.map(({ id }) => id)).toEqual([`${OTHER_MESSAGE_ID}의 답글`]));
  });
});
