import Link from 'next/link';
import type { ReactNode } from 'react';

import { MessageAuthorAvatar } from '@/entities/message/ui/message-author-avatar';
import { MessageKindLabel } from '@/entities/message/ui/message-kind-label';
import { MessagePostCard } from '@/entities/message/ui/message-post-card';
import { MessageRoomTags } from '@/entities/message/ui/message-room-tags';
import { MessageText } from '@/entities/message/ui/message-text';
import type { MessageResponse, UserSummaryResponse } from '@/shared/api/generated';
import { getProfilePath } from '@/shared/config/navigation';
import { formatMessageTime } from '@/shared/lib/format-date';
import { Avatar, AvatarFallback } from '@/shared/ui/avatar';
import { Message, MessageAvatar, MessageContent, MessageHeader } from '@/shared/ui/message';

export type MessageRowProps = {
  message: MessageResponse;
  hasThreadLine?: boolean;
  mentionedAuthor?: UserSummaryResponse | null;
  actions?: ReactNode;
  moreMenu?: ReactNode;
};

export type RenderMessageRow = (row: Omit<MessageRowProps, 'actions' | 'moreMenu'>) => ReactNode;

const BANNED_AUTHOR_NAME = '차단한 사용자';
const BANNED_REPLY_CONTENT = '차단한 사용자의 답글이에요';

export function MessageRow({ message, hasThreadLine = false, mentionedAuthor, actions, moreMenu }: MessageRowProps) {
  const { kind, author, rooms, content, continuedContents, mentions, post, createdAt } = message;
  const paragraphCount = continuedContents.length + 1;

  if (message.isBanned) return <BannedReplyRow createdAt={createdAt} hasThreadLine={hasThreadLine} />;

  return (
    <>
      <MessageRowLayout
        avatar={<MessageAuthorAvatar author={author} />}
        hasThreadLine={paragraphCount > 1 || hasThreadLine}
      >
        <div className="flex min-w-0 items-start justify-between gap-2">
          <MessageHeader>
            <Link href={getProfilePath(author.id)} className="text-message min-w-0 font-bold hover:underline">
              {author.name}
            </Link>
            {kind !== 'REPLY' && <MessageRoomTags rooms={rooms} />}
            <MessageTime createdAt={createdAt} />
          </MessageHeader>
          {moreMenu}
        </div>
        <MessageKindLabel kind={kind} post={post} />
        {(content || mentionedAuthor) && (
          <MessageText text={content} mentions={mentions} mentionedAuthor={mentionedAuthor} />
        )}
        {kind === 'POST' && post && <MessagePostCard post={post} author={author} />}
        {actions}
      </MessageRowLayout>
      {continuedContents.map((continuedContent, index) => {
        const position = index + 2;

        return (
          <MessageRowLayout
            key={position}
            avatar={<MessageAuthorAvatar author={author} />}
            hasThreadLine={position < paragraphCount || hasThreadLine}
          >
            <MessageHeader>
              <span className="text-message min-w-0 font-bold">{author.name}</span>
              <span className="text-meta text-muted-foreground">
                {position}/{paragraphCount}
              </span>
            </MessageHeader>
            <MessageText text={continuedContent} mentions={mentions} />
          </MessageRowLayout>
        );
      })}
    </>
  );
}

// 가려진 답글의 author는 실제로 없는 사용자라 이름, 색, 프로필 주소를 만드는 데 쓰지 않는다.
function BannedReplyRow({ createdAt, hasThreadLine }: { createdAt: string; hasThreadLine: boolean }) {
  return (
    <MessageRowLayout
      avatar={
        <Avatar aria-hidden className="size-9">
          <AvatarFallback />
        </Avatar>
      }
      hasThreadLine={hasThreadLine}
    >
      <MessageHeader>
        <span className="text-message font-bold">{BANNED_AUTHOR_NAME}</span>
        <MessageTime createdAt={createdAt} />
      </MessageHeader>
      <p className="text-message text-muted-foreground">{BANNED_REPLY_CONTENT}</p>
    </MessageRowLayout>
  );
}

function MessageTime({ createdAt }: { createdAt: string }) {
  return (
    <time className="text-meta text-muted-foreground" dateTime={createdAt} suppressHydrationWarning>
      {formatMessageTime(createdAt)}
    </time>
  );
}

type MessageRowLayoutProps = {
  avatar: ReactNode;
  hasThreadLine: boolean;
  children: ReactNode;
};

function MessageRowLayout({ avatar, hasThreadLine, children }: MessageRowLayoutProps) {
  return (
    <Message>
      <MessageAvatar>
        {avatar}
        {hasThreadLine && (
          <span aria-hidden data-testid="message-thread-line" className="bg-accent w-0.5 flex-1 rounded-full" />
        )}
      </MessageAvatar>
      <MessageContent>{children}</MessageContent>
    </Message>
  );
}
