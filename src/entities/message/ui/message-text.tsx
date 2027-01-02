import Link from 'next/link';
import type { ReactNode } from 'react';

import { splitMessageText } from '@/entities/message/lib/split-message-text';
import type { MessageMentionResponse, UserSummaryResponse } from '@/shared/api/generated';
import { getProfilePath } from '@/shared/config/navigation';

type Props = {
  text: string;
  mentions: MessageMentionResponse[];
  mentionedAuthor?: UserSummaryResponse | null;
};

export function MessageText({ text, mentions, mentionedAuthor }: Props) {
  return (
    <p className="text-message whitespace-pre-wrap">
      {mentionedAuthor && (
        <>
          <MentionLink userId={mentionedAuthor.id}>@{mentionedAuthor.handle}</MentionLink>
          {text && ' '}
        </>
      )}
      {linkUrlsAndMentions(text, mentions)}
    </p>
  );
}

function MentionLink({ userId, children }: { userId: string; children: ReactNode }) {
  return (
    <Link href={getProfilePath(userId)} className="font-semibold hover:underline">
      {children}
    </Link>
  );
}

const linkUrlsAndMentions = (text: string, mentions: MessageMentionResponse[]) => {
  const userIdByHandle = new Map(mentions.map(({ handle, userId }) => [handle, userId]));

  return splitMessageText(text).map((segment, index) => {
    if (segment.type === 'url' && segment.isLink) {
      return (
        <a
          key={index}
          href={segment.text}
          target="_blank"
          rel="noopener noreferrer"
          className="underline underline-offset-2"
        >
          {segment.text}
        </a>
      );
    }

    const mentionedUserId = segment.type === 'mention' && userIdByHandle.get(segment.handle);
    if (!mentionedUserId) return segment.text;

    return (
      <MentionLink key={index} userId={mentionedUserId}>
        {segment.text}
      </MentionLink>
    );
  });
};
