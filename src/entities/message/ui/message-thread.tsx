'use client';

import { useId, useRef, useState } from 'react';

import { useRecordMessageView } from '@/entities/message/api/use-record-message-view';
import { MessageReplyList } from '@/entities/message/ui/message-reply-list';
import { MessageRow, type RenderMessageRow } from '@/entities/message/ui/message-row';
import type { MessageThreadResponse } from '@/shared/api/generated';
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
  const instanceId = useId();
  const [source, setSource] = useState({ thread, version: 0 });
  // 새 묶음이 오면 이전 조회와 늦은 응답을 분리하되, 펼쳐 둔 목록은 그대로 둔다.
  if (thread !== source.thread) setSource({ thread, version: source.version + 1 });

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
            threadVersion={`${instanceId}-${source.version}`}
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
