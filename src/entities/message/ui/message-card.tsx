import { Fragment } from 'react';

import { MessageRow, type RenderMessageRow } from '@/entities/message/ui/message-row';
import type { MessageResponse } from '@/shared/api/generated';
import { MessageGroup } from '@/shared/ui/message';

type Props = {
  message: MessageResponse;
  replies?: MessageResponse[];
  renderRow?: RenderMessageRow;
};

const renderMessageRow: RenderMessageRow = (row) => <MessageRow {...row} />;

export function MessageCard({ message, replies = [], renderRow = renderMessageRow }: Props) {
  return (
    <article className="border-border hover:bg-muted/50 border-b px-4 pt-3 transition-colors duration-150 ease-out">
      <MessageGroup>
        {renderRow({ message, hasThreadLine: replies.length > 0 })}
        {replies.map((reply, index) => (
          <Fragment key={reply.id}>
            {renderRow({
              message: reply,
              hasThreadLine: index < replies.length - 1,
              mentionedAuthor: reply.parentAuthor,
            })}
          </Fragment>
        ))}
      </MessageGroup>
    </article>
  );
}
