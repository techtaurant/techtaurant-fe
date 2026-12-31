'use client';

import { type QueryClient, type QueryFilters, useQueryClient } from '@tanstack/react-query';
import { MessagesSquare } from 'lucide-react';
import { Fragment, useEffect, useRef, useState } from 'react';

import {
  ConversationSkeleton,
  DayDivider,
  getMessagesQueryKey,
  MessageThread,
  PendingConversationSkeleton,
  useConversationPages,
} from '@/entities/message';
import { useGetRoomMessages } from '@/entities/room';
import { useCachedMe } from '@/entities/user';
import { ApiError } from '@/shared/api/api-error';
import type { RoomResponse } from '@/shared/api/generated';
import { formatAbsoluteDate } from '@/shared/lib/format-date';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/shared/ui/empty';
import { Observer } from '@/shared/ui/intersection-observer';
import { LoadErrorState } from '@/shared/ui/load-error-state';
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from '@/shared/ui/message-scroller';
import { PageColumn } from '@/shared/ui/page-column';

const LOAD_ERROR = '대화를 불러오지 못했어요.';
const OLDER_ERROR = '이전 대화를 불러오지 못했어요.';
const NEWER_ERROR = '다음 대화를 불러오지 못했어요.';
const EMPTY_TITLE = '아직 대화가 없어요';
const EMPTY_DESCRIPTION = '태그가 붙은 글과 링크, 메시지가 올라오면 여기에 모여요.';

// 방을 떠난 사이에 계정이 바뀐 경우에도 같은 캐시의 마지막 사용자를 확인한다.
const readers = new WeakMap<QueryClient, string>();

export function RoomConversation({ room }: { room: RoomResponse }) {
  const client = useQueryClient();
  const { data, error } = useCachedMe();
  const loggedOut = error instanceof ApiError && error.httpStatus === 401;
  const reader = loggedOut || (data && !data.data) ? 'guest' : data?.data?.id;
  const [owner, setOwner] = useState(() => readers.get(client) ?? reader);
  // 셸에서 내 정보를 처음 받은 때는 서버에서 미리 읽은 방을 그대로 쓴다.
  if (owner === undefined && reader !== undefined) setOwner(reader);
  const switching = owner !== undefined && reader !== undefined && owner !== reader;

  useEffect(() => {
    if (!switching) {
      if (reader) readers.set(client, reader);
      return;
    }

    const conversations: QueryFilters = {
      queryKey: getMessagesQueryKey(),
      predicate: ({ queryKey }) => queryKey[1] === 'room' || queryKey[1] === 'replies',
    };
    let current = true;
    void client.cancelQueries(conversations).then(() => {
      if (!current) return;
      client.removeQueries(conversations);
      readers.delete(client);
      setOwner(reader);
    });
    return () => {
      current = false;
    };
  }, [client, reader, switching]);

  if (switching) return <ConversationSkeleton />;
  return <RoomTimeline room={room} />;
}

function RoomTimeline({ room }: { room: RoomResponse }) {
  const conversation = useGetRoomMessages({ roomId: room.id });
  const { data, isPending, isFetchingPreviousPage, isFetchingNextPage, refetch } = conversation;
  const { readOlder, readNewer, olderFailed, newerFailed } = useConversationPages(conversation);
  if (isPending) return <ConversationSkeleton />;
  if (!data) return <LoadErrorState title={LOAD_ERROR} onRetry={refetch} />;

  const first = data.pages[0].data;
  const last = data.pages.at(-1)?.data;
  const messages = data.pages.flatMap(
    (page) =>
      page.data?.content.flatMap((entry) =>
        entry.thread ? [{ thread: entry.thread, createdAt: entry.createdAt }] : [],
      ) ?? [],
  );
  if (!messages.length && !first?.hasPrevious && !last?.hasNext && !newerFailed)
    return (
      <Empty>
        <EmptyHeader>
          <EmptyMedia>
            <MessagesSquare aria-hidden className="text-muted-foreground size-12" />
          </EmptyMedia>
          <EmptyTitle>{EMPTY_TITLE}</EmptyTitle>
          <EmptyDescription>
            #{room.name} {EMPTY_DESCRIPTION}
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );

  return (
    <MessageScrollerProvider autoScroll>
      <div className="@container flex min-h-0 flex-1 flex-col">
        <MessageScroller>
          <MessageScrollerViewport aria-label={`#${room.name} 대화`} className="overflow-x-hidden">
            {olderFailed && !isFetchingPreviousPage && <LoadErrorState title={OLDER_ERROR} onRetry={readOlder} />}
            {first?.hasPrevious && !olderFailed && <ConversationEdge key={first.previousCursor} read={readOlder} />}
            {/* 100cqi에는 세로 스크롤 막대 너비도 포함되므로 대화 칸을 넘어간 부분을 자른다. */}
            <MessageScrollerContent spacing="flush" className="overflow-x-clip">
              {messages.map(({ thread, createdAt }, index) => {
                const { id } = thread.message;
                const divider =
                  !index || formatAbsoluteDate(messages[index - 1].createdAt) !== formatAbsoluteDate(createdAt);
                return (
                  <Fragment key={id}>
                    {/* 같은 날짜의 대화가 앞에 붙어도 위치를 재는 메시지에 구분선 높이가 섞이지 않게 한다. */}
                    <div className="w-conversation-area">
                      {divider && (
                        <PageColumn inset="none">
                          <DayDivider createdAt={createdAt} />
                        </PageColumn>
                      )}
                    </div>
                    {/* WebKit은 앞에 붙인 행의 추정 높이가 바뀌면 읽던 카드까지 밀어낸다. */}
                    <MessageScrollerItem messageId={id} virtualized={false}>
                      <div className="w-conversation-area">
                        <PageColumn inset="none">
                          <MessageThread thread={thread} />
                        </PageColumn>
                      </div>
                    </MessageScrollerItem>
                  </Fragment>
                );
              })}
              {/* 맨 아래를 보던 경우에만 안내까지 따라가도록 스크롤 부품이 높이를 재는 안쪽에 둔다. */}
              {newerFailed && !isFetchingNextPage && <LoadErrorState title={NEWER_ERROR} onRetry={readNewer} />}
            </MessageScrollerContent>
            {last?.hasNext && !newerFailed && <ConversationEdge key={last.nextCursor} read={readNewer} />}
          </MessageScrollerViewport>
          <MessageScrollerButton size="icon" />
          <PendingConversationSkeleton />
        </MessageScroller>
      </div>
    </MessageScrollerProvider>
  );
}

// 다시 읽는 중 끝에 닿아도 보이는 동안에는 읽기가 끝났을 때 이어 간다.
function ConversationEdge({ read }: { read: () => void }) {
  const visible = useRef(false);
  useEffect(() => {
    if (visible.current) read();
  }, [read]);
  const onEnter = () => {
    visible.current = true;
    read();
  };
  const onLeave = () => {
    visible.current = false;
  };
  return <Observer className="h-0" onEnter={onEnter} onLeave={onLeave} />;
}
