import { type MessageResponse, MessageRow, type MessageRowProps } from '@/entities/message';
import { MessageActions, type OnReply } from '@/features/message-interactions/ui/message-actions';

type Props = Omit<MessageRowProps, 'actions' | 'moreMenu'> & { rootMessage?: MessageResponse; onReply?: OnReply };

export function MessageRowWithActions({ rootMessage, onReply, ...row }: Props) {
  return (
    <MessageRow
      {...row}
      actions={<MessageActions message={row.message} rootMessage={rootMessage} onReply={onReply} />}
    />
  );
}
