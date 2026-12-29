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
});
