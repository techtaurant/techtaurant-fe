import { MessageRow, type RenderMessageRow } from '@/entities/message/ui/message-row';
import type { MessageResponse } from '@/shared/api/generated';
import { MessageGroup } from '@/shared/ui/message';

type Props = {
  message: MessageResponse;
  renderRow?: RenderMessageRow;
};

const renderMessageRow: RenderMessageRow = (row) => <MessageRow {...row} />;

export function MessageCard({ message, renderRow = renderMessageRow }: Props) {
  return (
    <article className="border-border hover:bg-muted/50 border-b px-4 pt-3 transition-colors duration-150 ease-out">
      <MessageGroup>{renderRow({ message })}</MessageGroup>
    </article>
  );
}
