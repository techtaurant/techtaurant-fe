import { dehydrate, type DehydratedState, HydrationBoundary, onlineManager, QueryClient } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';

import { getMessageRepliesQueryKey, useGetMessageReplies } from '@/entities/message/api/use-get-message-replies';
import { createMessage } from '@/entities/message/testing/create-message';
import { MessageCard } from '@/entities/message/ui/message-card';
import type { RenderMessageRow } from '@/entities/message/ui/message-row';
import type { MessageResponse } from '@/shared/api/generated';
import { getQueryClient, ReactQueryProvider } from '@/shared/api/react-query-provider';
import { ModalProvider } from '@/shared/ui/modal';
import { toast, Toaster } from '@/shared/ui/toast';

const ME = { id: '0199d3c4-7a10-7c3e-9f52-3b8e6a1d4c70', name: '하나', handle: 'hana.dev', isAgent: false };
const MINSU = { id: '0199d3c4-7a10-7c3e-9f52-3b8e6a1d4c71', name: '김디비', handle: 'minsu.db', isAgent: false };
export const BLOCK_TARGET = {
  id: '0199d3c4-7a10-7c3e-9f52-3b8e6a1d4c72',
  name: '프론트준',
  handle: 'front.jun',
  isAgent: false,
};
export const BLOCK_TARGET_TRACES = [BLOCK_TARGET.id, BLOCK_TARGET.name, BLOCK_TARGET.handle];
export const MASKED_REPLY_TEXT = '차단한 사용자의 답글이에요';
export const LOAD_FAILED_TEXT = '대화를 불러오지 못했어요';
// 이 대화에는 차단할 사람이 나오지 않는다.
export const UNRELATED_CONVERSATION_ID = 'unrelated-conversation';
export const UNRELATED_REPLY_TEXT = '인덱스를 다시 만들었어요';

const ROOT_MESSAGE = createMessage({ author: ME, replyCount: 2 });
const MASKED_AUTHOR = {
  ...ME,
  id: '0199d3c4-7a10-7c3e-9f52-3b8e6a1d4c73',
  name: 'banned_a1b2c3',
  handle: 'banned_a1b2c3',
};

const createReplies = (isTargetBlocked: boolean) => [
  createMessage({
    id: 'target-reply',
    kind: 'REPLY',
    author: isTargetBlocked ? MASKED_AUTHOR : BLOCK_TARGET,
    content: isTargetBlocked ? '' : 'p99도 보셨나요?',
    isBanned: isTargetBlocked,
  }),
  createMessage({
    id: 'answer-to-target',
    kind: 'REPLY',
    author: MINSU,
    content: isTargetBlocked ? '로그를 켜 볼게요' : `@${BLOCK_TARGET.handle} 로그를 켜 볼게요`,
    mentions: isTargetBlocked ? [] : [{ handle: BLOCK_TARGET.handle, userId: BLOCK_TARGET.id }],
    parentAuthor: isTargetBlocked ? null : BLOCK_TARGET,
  }),
];

const UNRELATED_REPLIES = [
  createMessage({ id: 'unrelated-reply', kind: 'REPLY', author: MINSU, content: UNRELATED_REPLY_TEXT }),
];

// 차단 여부에 따라 답글을 가려 보내는 서버를 이 describe의 테스트마다 새로 둔다. 답글은 요청을 받은 때의 차단 여부로 정한다.
export const setUpBlockableServer = ({ isTargetBlocked = false } = {}) => {
  const originalFetch = global.fetch;
  let isBlocked = isTargetBlocked;
  let isBlockFailing = false;
  let isDisconnectingAfterBlock = false;
  let areRepliesFailing = false;
  let fixedReplies: MessageResponse[] | undefined;
  let nextRepliesGate: Promise<void> | undefined;
  let repliesRequestCount = 0;

  const respondToReplies = async (pathname: string, signal?: AbortSignal | null) => {
    const targetReplies = fixedReplies ?? createReplies(isBlocked);
    const replies = pathname.includes(UNRELATED_CONVERSATION_ID) ? UNRELATED_REPLIES : targetReplies;
    const gate = nextRepliesGate;
    nextRepliesGate = undefined;
    repliesRequestCount += 1;
    await Promise.race([gate, new Promise((_, reject) => signal?.addEventListener('abort', reject))]);
    if (areRepliesFailing) return createResponse(null, 500);

    return createResponse({ content: replies, nextCursor: null });
  };

  const respond: typeof fetch = async (input, { method, signal } = {}) => {
    const { pathname } = new URL(String(input));
    if (pathname.endsWith('/replies')) return respondToReplies(pathname, signal);
    if (pathname.endsWith('/users/me')) return createResponse(ME);
    if (pathname.endsWith('/bans')) {
      return createResponse(isBlocked ? [{ userId: BLOCK_TARGET.id, name: BLOCK_TARGET.name }] : []);
    }
    if (!pathname.endsWith(`/users/${BLOCK_TARGET.id}/ban`)) throw new Error(`정하지 않은 요청: ${method} ${pathname}`);
    if (isBlockFailing) return createResponse(null, 500);

    isBlocked = method === 'POST';
    if (isDisconnectingAfterBlock) onlineManager.setOnline(false);
    return createResponse(null);
  };

  beforeEach(() => {
    isBlocked = isTargetBlocked;
    isBlockFailing = false;
    isDisconnectingAfterBlock = false;
    areRepliesFailing = false;
    fixedReplies = undefined;
    nextRepliesGate = undefined;
    repliesRequestCount = 0;
    global.fetch = respond;
    // 토스트가 화면의 움직임 설정을 묻는데 jsdom에는 없다.
    window.matchMedia = jest
      .fn()
      .mockReturnValue({ matches: false, addEventListener: jest.fn(), removeEventListener: jest.fn() });
  });

  afterEach(() => {
    global.fetch = originalFetch;
    onlineManager.setOnline(true);
    getQueryClient().clear();
    act(() => void toast.dismiss());
  });

  return {
    setTargetBlocked: (isTargetBlockedNow: boolean) => {
      isBlocked = isTargetBlockedNow;
    },
    failBlock: () => {
      isBlockFailing = true;
    },
    disconnectAfterBlock: () => {
      isDisconnectingAfterBlock = true;
    },
    setRepliesFailing: (areRepliesFailingNow: boolean) => {
      areRepliesFailing = areRepliesFailingNow;
    },
    // 차단 여부와 상관없이 늘 이 답글을 보낸다.
    setFixedReplies: (replies: MessageResponse[]) => {
      fixedReplies = replies;
    },
    // 다음 답글 요청 하나의 응답을 붙잡는다. 돌려준 함수로 응답을 보내거나 실패시킨다.
    holdNextReplies: () => {
      const { promise, resolve, reject } = Promise.withResolvers<void>();
      promise.catch(() => {});
      nextRepliesGate = promise;
      return { release: () => act(async () => resolve()), fail: () => act(async () => reject(new Error('연결 끊김'))) };
    },
    // 서버가 화면을 그리며 미리 읽어 브라우저로 보내는 답글이다. 지금의 차단 여부로 정한다.
    // clockOffset은 서버의 시계가 브라우저보다 빠른 만큼(ms)이다.
    prefetchReplies: ({ clockOffset = 0 } = {}) => {
      const serverQueryClient = new QueryClient();
      const page = {
        status: 200,
        message: '',
        data: { content: fixedReplies ?? createReplies(isBlocked), nextCursor: null },
      };
      serverQueryClient.setQueryData(
        getMessageRepliesQueryKey(ROOT_MESSAGE.id, ROOT_MESSAGE.id),
        { pages: [page], pageParams: [undefined] },
        { updatedAt: Date.now() + clockOffset },
      );
      return dehydrate(serverQueryClient);
    },
    getRepliesRequestCount: () => repliesRequestCount,
  };
};

const createResponse = (data: unknown, status = 200) => {
  return {
    ok: status < 400,
    status,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ status, message: '', data }),
  } as Response;
};

type ConversationProps = { label?: string; rootMessageId?: string; renderRow?: RenderMessageRow };

export function Conversation({ label = '대화', rootMessageId = ROOT_MESSAGE.id, renderRow }: ConversationProps) {
  const { data: replies, isError } = useGetMessageReplies({ messageId: rootMessageId, rootMessageId });

  return (
    <section aria-label={label}>
      {replies && <MessageCard message={ROOT_MESSAGE} replies={replies} renderRow={renderRow} />}
      {!replies && isError && LOAD_FAILED_TEXT}
    </section>
  );
}

// renderRow를 넘기면 버튼과 메뉴가 붙은 행처럼 다른 행으로 대화를 그린다.
export const renderWithConversation = (blockControl?: ReactNode, renderRow?: RenderMessageRow) => {
  const createScreen = (isConversationOpen: boolean, serverState?: DehydratedState) => (
    <ReactQueryProvider>
      <ModalProvider>
        {blockControl}
        {isConversationOpen && (
          <HydrationBoundary state={serverState}>
            <Conversation renderRow={renderRow} />
          </HydrationBoundary>
        )}
        <Toaster />
      </ModalProvider>
    </ReactQueryProvider>
  );
  const { rerender } = render(createScreen(true));

  return {
    leaveConversation: () => rerender(createScreen(false)),
    // 서버가 미리 읽어 보낸 답글을 넘기면 그것으로 연다.
    openConversation: (serverState?: DehydratedState) => rerender(createScreen(true, serverState)),
  };
};

// TanStack Query는 바뀐 값을 다음 차례에 화면에 알린다.
export const flushQueryUpdates = () => act(() => new Promise<void>((resolve) => setTimeout(resolve)));

// 이름, 아이디, 프로필 링크 가운데 하나라도 대화에 남아 있는지 본다.
export const isTargetShown = () => {
  const { innerHTML } = screen.getByRole('region', { name: '대화' });
  return BLOCK_TARGET_TRACES.some((trace) => innerHTML.includes(trace));
};
