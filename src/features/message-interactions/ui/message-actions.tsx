'use client';

import { type LucideIcon, MessageCircle, Send } from 'lucide-react';
import Link from 'next/link';
import type { ReactElement } from 'react';

import { getMessagePath, type MessageReplyTarget, type MessageResponse } from '@/entities/message';
import { copyMessageLink } from '@/features/message-interactions/lib/copy-message-link';
import { MessageRepostButton } from '@/features/message-interactions/ui/message-repost-button';
import { MessageVoteControl } from '@/features/message-interactions/ui/message-vote-control';
import { Button, buttonVariants } from '@/shared/ui/button';
import { MessageFooter } from '@/shared/ui/message';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip';

export type OnReply = (replyTarget: MessageReplyTarget) => void;

type Props = {
  message: MessageResponse;
  rootMessage?: MessageResponse;
  onReply?: OnReply;
};

export function MessageActions({ message, rootMessage, onReply }: Props) {
  const { id, kind, author, content } = message;
  const messagePath = getMessagePath(message, rootMessage);

  return (
    <MessageFooter>
      <MessageAction
        label="답글 달기"
        icon={MessageCircle}
        // 답글을 받을 곳이 없는 화면에서는 그 메시지가 보이는 화면으로 가서 쓴다.
        control={
          onReply ? (
            <Button
              variant="ghost"
              size="icon"
              onClick={() => onReply({ messageId: id, authorName: author.name, content })}
            />
          ) : (
            <Link href={messagePath} className={buttonVariants({ variant: 'ghost', size: 'icon' })} />
          )
        }
      />
      <MessageVoteControl message={message} />
      {/* 답글은 서버가 리포스트를 받지 않고, 주소는 "더 보기"에서 복사한다. */}
      {kind !== 'REPLY' && (
        <>
          <MessageRepostButton message={message} />
          <MessageAction
            label="공유"
            icon={Send}
            control={<Button variant="ghost" size="icon" onClick={() => copyMessageLink(messagePath)} />}
          />
        </>
      )}
    </MessageFooter>
  );
}

type MessageActionProps = {
  label: string;
  icon: LucideIcon;
  control: ReactElement;
};

function MessageAction({ label, icon: ActionIcon, control }: MessageActionProps) {
  return (
    <Tooltip>
      <TooltipTrigger render={control} aria-label={label}>
        <ActionIcon aria-hidden className="size-5" />
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
