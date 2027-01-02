import { MessageCard, type MessageResponse } from '@/entities/message';
import type { OnReply } from '@/features/message-interactions/ui/message-actions';
import { MessageRowWithActions } from '@/features/message-interactions/ui/message-row-with-actions';

type Props = {
  message: MessageResponse;
  replies?: MessageResponse[];
  onReply?: OnReply;
};

export function MessageCardWithActions({ message, replies, onReply }: Props) {
  return (
    <MessageCard
      message={message}
      replies={replies}
      renderRow={(row) => <MessageRowWithActions {...row} rootMessage={message} onReply={onReply} />}
    />
  );
}
