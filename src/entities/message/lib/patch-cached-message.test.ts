import { QueryClient, QueryObserver } from '@tanstack/react-query';

import { getMessagesQueryKey } from '@/entities/message/api/use-get-message-replies';
import { patchCachedMessage } from '@/entities/message/lib/patch-cached-message';
import { createMessage } from '@/entities/message/testing/create-message';

const MESSAGE_ID = '0199d3c4-7a10-7c3e-9f52-3b8e6a1d4c01';
const RECEIVED_AT = new Date('2026-12-25T00:00:00Z').getTime();

const createQueryKey = (listName: string) => [...getMessagesQueryKey(), listName];
const createPages = (...contents: unknown[][]) => ({
  pages: contents.map((content) => ({ status: 200, message: '', data: { content, nextCursor: null } })),
  pageParams: contents.map(() => undefined),
});

describe('patchCachedMessage', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient();
  });

  afterEach(() => {
    queryClient.clear();
  });

  const cacheList = (listName: string, data: unknown) =>
    queryClient.setQueryData(createQueryKey(listName), data, { updatedAt: RECEIVED_AT });
  const readList = (listName: string) => queryClient.getQueryData(createQueryKey(listName));
  const readListState = (listName: string) => queryClient.getQueryState(createQueryKey(listName));

  it('목록의 모양과 상관없이 같은 메시지를 모두 고치고, 나머지와 받은 시각은 그대로 둔다', () => {
    const message = createMessage({ id: MESSAGE_ID, likeCount: 15 });
    const patchedMessage = { ...message, likeCount: 16 };
    const otherMessage = createMessage({ id: 'other', likeCount: 15 });
    const otherConversation = { message: otherMessage, replies: [] };
    cacheList('replies', createPages([otherMessage], [message, otherMessage]));
    cacheList('conversations', createPages([otherConversation, { message: otherMessage, replies: [message] }]));
    cacheList('detail', { status: 200, message: '', data: message });

    patchCachedMessage(queryClient, MESSAGE_ID, { likeCount: 16 });

    expect(readList('replies')).toEqual(createPages([otherMessage], [patchedMessage, otherMessage]));
    expect(readList('conversations')).toEqual(
      createPages([otherConversation, { message: otherMessage, replies: [patchedMessage] }]),
    );
    expect(readList('detail')).toEqual({ status: 200, message: '', data: patchedMessage });
    for (const listName of ['replies', 'conversations', 'detail']) {
      expect(readListState(listName)?.dataUpdatedAt).toBe(RECEIVED_AT);
    }
  });

  it('저장된 메시지마다 그 메시지의 지금 값으로 고칠 값을 정한다', () => {
    cacheList('room', createPages([createMessage({ id: MESSAGE_ID, likeCount: 15 })]));
    cacheList('home', createPages([createMessage({ id: MESSAGE_ID, likeCount: 20 })]));

    patchCachedMessage(queryClient, MESSAGE_ID, ({ likeCount }) => ({ likeCount: likeCount + 1 }));

    expect(readList('room')).toEqual(createPages([createMessage({ id: MESSAGE_ID, likeCount: 16 })]));
    expect(readList('home')).toEqual(createPages([createMessage({ id: MESSAGE_ID, likeCount: 21 })]));
  });

  it('그 메시지가 없는 조회와 메시지가 아닌 조회에는 아무것도 넣지 않는다', () => {
    const otherList = createPages([createMessage({ id: 'other' })]);
    const post = { data: { id: MESSAGE_ID, likeCount: 15 } };
    cacheList('other', otherList);
    queryClient.setQueryData(['posts'], post, { updatedAt: RECEIVED_AT });

    patchCachedMessage(queryClient, MESSAGE_ID, { likeCount: 16 });

    expect(readList('other')).toBe(otherList);
    expect(readListState('other')).toMatchObject({ dataUpdatedAt: RECEIVED_AT, dataUpdateCount: 1 });
    expect(queryClient.getQueryData(['posts'])).toBe(post);
  });

  it('다시 읽기로 한 조회는 화면에 있으면 고치고, 화면에 없으면 무효화된 채로 남긴다', () => {
    cacheList('open', createPages([createMessage({ id: MESSAGE_ID })]));
    cacheList('closed', createPages([createMessage({ id: MESSAGE_ID })]));
    const openList = new QueryObserver(queryClient, {
      queryKey: createQueryKey('open'),
      queryFn: () => new Promise(() => {}),
      staleTime: Infinity,
    });
    const closeList = openList.subscribe(() => {});
    void queryClient.invalidateQueries({ queryKey: getMessagesQueryKey() });

    patchCachedMessage(queryClient, MESSAGE_ID, { likeCount: 16 });

    expect(readList('open')).toEqual(createPages([createMessage({ id: MESSAGE_ID, likeCount: 16 })]));
    expect(readListState('closed')?.isInvalidated).toBe(true);
    closeList();
  });

  describe('화면에 있는 조회를 다시 읽을 때', () => {
    const flush = () => new Promise((resolve) => setTimeout(resolve));

    const openInvalidatedList = async () => {
      const requests: PromiseWithResolvers<unknown>[] = [];
      const cancelRequest = jest.fn();
      const openList = () =>
        new QueryObserver(queryClient, {
          queryKey: createQueryKey('open'),
          queryFn: ({ signal }) => {
            signal.addEventListener('abort', cancelRequest);
            requests.push(Promise.withResolvers());
            return requests[requests.length - 1].promise;
          },
          retry: false,
          staleTime: Infinity,
        }).subscribe(() => {});
      cacheList('open', createPages([createMessage({ id: MESSAGE_ID, likeCount: 15 })]));
      const closeList = openList();
      void queryClient.invalidateQueries({ queryKey: getMessagesQueryKey() });
      await flush();

      return { requests, cancelRequest, openList, closeList };
    };
    const patchLikeCount = () => {
      patchCachedMessage(queryClient, MESSAGE_ID, { likeCount: 16 });
      expect(readList('open')).toEqual(createPages([createMessage({ id: MESSAGE_ID, likeCount: 16 })]));
    };

    it('다시 읽지 못한 조회를 고쳐도, 다시 열 때 다시 읽는다', async () => {
      const { requests, openList, closeList } = await openInvalidatedList();
      requests[0].reject(new Error('연결 끊김'));
      await flush();

      patchLikeCount();
      closeList();
      openList();

      expect(requests).toHaveLength(2);
    });

    it('다시 읽는 중에 고치고 화면을 떠나도, 다시 열 때 다시 읽는다', async () => {
      const { requests, openList, closeList } = await openInvalidatedList();

      patchLikeCount();
      closeList();
      await flush();
      openList();

      expect(requests).toHaveLength(2);
    });

    it('고친 뒤에 다시 읽지 못하면, 고친 값을 보이다가 다시 열 때 다시 읽는다', async () => {
      const { requests, openList, closeList } = await openInvalidatedList();

      patchLikeCount();
      requests[0].reject(new Error('연결 끊김'));
      await flush();
      expect(readList('open')).toEqual(createPages([createMessage({ id: MESSAGE_ID, likeCount: 16 })]));
      closeList();
      openList();

      expect(requests).toHaveLength(2);
    });

    it('진행 중인 요청을 취소하거나 더 보내지 않고, 다 읽으면 새 내용으로 바뀌어 다시 열 때 읽지 않는다', async () => {
      const { requests, cancelRequest, openList, closeList } = await openInvalidatedList();
      const newList = createPages([createMessage({ id: MESSAGE_ID, likeCount: 20 })]);

      patchLikeCount();
      await flush();
      expect(requests).toHaveLength(1);
      expect(cancelRequest).not.toHaveBeenCalled();
      requests[0].resolve(newList);
      await flush();
      closeList();
      openList();

      expect(readList('open')).toEqual(newList);
      expect(requests).toHaveLength(1);
    });
  });
});
