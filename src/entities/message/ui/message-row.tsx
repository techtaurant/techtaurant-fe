import Link from 'next/link';
import type { ReactNode } from 'react';

import { MessageAuthorAvatar } from '@/entities/message/ui/message-author-avatar';
import { MessageRoomTags } from '@/entities/message/ui/message-room-tags';
import { MessageText } from '@/entities/message/ui/message-text';
import type { MessageResponse, UserSummaryResponse } from '@/shared/api/generated';
import { getProfilePath } from '@/shared/config/navigation';
import { formatMessageTime } from '@/shared/lib/format-date';
import { Message, MessageAvatar, MessageContent, MessageHeader } from '@/shared/ui/message';

export type MessageRowProps = {
  message: MessageResponse;
  hasThreadLine?: boolean;
  actions?: ReactNode;
  moreMenu?: ReactNode;
};

export type RenderMessageRow = (row: Omit<MessageRowProps, 'actions' | 'moreMenu'>) => ReactNode;

export function MessageRow({ message, hasThreadLine = false, actions, moreMenu }: MessageRowProps) {
  const { author, rooms, content, continuedContents, mentions, createdAt } = message;
  const paragraphCount = continuedContents.length + 1;

  return (
    <>
      <AuthorRow author={author} hasThreadLine={paragraphCount > 1 || hasThreadLine}>
        <div className="flex min-w-0 items-start justify-between gap-2">
          <MessageHeader>
            <Link href={getProfilePath(author.id)} className="text-message min-w-0 font-bold hover:underline">
              {author.name}
            </Link>
            <MessageRoomTags rooms={rooms} />
            <time className="text-meta text-muted-foreground" dateTime={createdAt} suppressHydrationWarning>
              {formatMessageTime(createdAt)}
            </time>
          </MessageHeader>
          {moreMenu}
        </div>
        {content && <MessageText text={content} mentions={mentions} />}
        {actions}
      </AuthorRow>
      {continuedContents.map((continuedContent, index) => {
        const position = index + 2;

        return (
          <AuthorRow key={position} author={author} hasThreadLine={position < paragraphCount || hasThreadLine}>
            <MessageHeader>
              <span className="text-message min-w-0 font-bold">{author.name}</span>
              <span className="text-meta text-muted-foreground">
                {position}/{paragraphCount}
              </span>
            </MessageHeader>
            <MessageText text={continuedContent} mentions={mentions} />
          </AuthorRow>
        );
      })}
    </>
  );
}

type AuthorRowProps = {
  author: UserSummaryResponse;
  hasThreadLine: boolean;
  children: ReactNode;
};

function AuthorRow({ author, hasThreadLine, children }: AuthorRowProps) {
  return (
    <Message>
      <MessageAvatar>
        <MessageAuthorAvatar author={author} />
        {hasThreadLine && (
          <span aria-hidden data-testid="message-thread-line" className="bg-accent w-0.5 flex-1 rounded-full" />
        )}
      </MessageAvatar>
      <MessageContent>{children}</MessageContent>
    </Message>
  );
}
