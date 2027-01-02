'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useLayoutEffect, useRef } from 'react';

import { getThreadRepliesQueryKey } from '@/entities/message/api/use-get-message-replies';
import { useRecordMessageView } from '@/entities/message/api/use-record-message-view';
import { MessageReplyList } from '@/entities/message/ui/message-reply-list';
import { MessageRow, type RenderMessageRow } from '@/entities/message/ui/message-row';
import type { MessageThreadResponse } from '@/shared/api/generated';
import { refetchWithNewRequest } from '@/shared/api/refetch-with-new-request';
import { MessageGroup } from '@/shared/ui/message';

type Props = {
  thread: MessageThreadResponse;
  renderRow?: RenderMessageRow;
  onExpandedChange?: (isExpanded: boolean) => void;
};

const renderMessageRow: RenderMessageRow = (row) => <MessageRow {...row} />;

export function MessageThread(props: Props) {
  return <Thread key={props.thread.message.id} {...props} />;
}

function Thread({ thread, renderRow = renderMessageRow, onExpandedChange }: Props) {
  const { message, replies, directReplyCount } = thread;
  const { mutate } = useRecordMessageView();
  const queryClient = useQueryClient();
  const previous = useRef(thread);

  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = thread;
    // 맨 위 글의 제목이나 추천만 바뀌면 답글 조회는 그대로 둔다.
    if (
      before.replies === thread.replies &&
      before.directReplyCount === thread.directReplyCount &&
      before.message.replyCount === thread.message.replyCount &&
      before.message.isBanned === thread.message.isBanned &&
      before.message.content === thread.message.content &&
      before.message.continuedContents === thread.message.continuedContents
    ) {
      return;
    }
    void refetchWithNewRequest(queryClient, getThreadRepliesQueryKey(message.id));
  }, [message.id, queryClient, thread]);

  const recorded = useRef(false);
  const expandedLists = useRef(0);

  const recordView = () => {
    if (recorded.current) return;
    recorded.current = true;
    mutate({ messageId: message.id });
  };

  const reportExpansion = (expanded: boolean) => {
    const wasExpanded = expandedLists.current > 0;
    expandedLists.current += expanded ? 1 : -1;
    const isExpanded = expandedLists.current > 0;
    if (wasExpanded !== isExpanded) onExpandedChange?.(isExpanded);
  };

  return (
    <article className="border-border hover:bg-muted/50 border-b px-4 pt-3 transition-colors duration-150 ease-out">
      <MessageGroup>
        {renderRow({ message, hasThreadLine: directReplyCount > 0 })}
        {directReplyCount > 0 && (
          <MessageReplyList
            rootMessageId={message.id}
            threadReplies={replies}
            parentId={message.id}
            replies={replies}
            total={directReplyCount}
            renderRow={renderRow}
            recordView={recordView}
            reportExpansion={reportExpansion}
          />
        )}
      </MessageGroup>
    </article>
  );
}
