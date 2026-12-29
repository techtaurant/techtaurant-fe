'use client';

import { MessageCircle } from 'lucide-react';

import type { MessageReplyTarget, MessageResponse } from '@/entities/message';
import { Button } from '@/shared/ui/button';
import { MessageFooter } from '@/shared/ui/message';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip';

export type OnReply = (replyTarget: MessageReplyTarget) => void;

type Props = {
  message: MessageResponse;
  onReply?: OnReply;
};

export function MessageActions({ message, onReply }: Props) {
  if (!onReply) return null;

  const { id, author, content } = message;

  return (
    <MessageFooter>
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              variant="ghost"
              size="icon"
              aria-label="답글 달기"
              onClick={() => onReply({ messageId: id, authorName: author.name, content })}
            />
          }
        >
          <MessageCircle aria-hidden className="size-5" />
        </TooltipTrigger>
        <TooltipContent>답글 달기</TooltipContent>
      </Tooltip>
    </MessageFooter>
  );
}
