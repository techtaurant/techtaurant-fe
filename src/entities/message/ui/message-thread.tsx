'use client';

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

export function MessageThread({ thread, renderRow = renderMessageRow }: Props) {
  const { message, replies, directReplyCount } = thread;

  return (
    <article className="border-border hover:bg-muted/50 border-b px-4 pt-3 transition-colors duration-150 ease-out">
      <MessageGroup>
        {renderRow({ message, hasThreadLine: directReplyCount > 0 })}
        {directReplyCount > 0 && (
          <MessageReplyList
            key={message.id}
            rootMessageId={message.id}
            parentId={message.id}
            replies={replies}
            total={directReplyCount}
            renderRow={renderRow}
          />
        )}
      </MessageGroup>
    </article>
  );
}
