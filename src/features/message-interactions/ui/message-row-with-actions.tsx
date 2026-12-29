import { MessageRow, type MessageRowProps } from '@/entities/message';
import { MessageActions, type OnReply } from '@/features/message-interactions/ui/message-actions';

type Props = Omit<MessageRowProps, 'actions' | 'moreMenu'> & { onReply?: OnReply };

export function MessageRowWithActions({ onReply, ...row }: Props) {
  return <MessageRow {...row} actions={<MessageActions message={row.message} onReply={onReply} />} />;
}
