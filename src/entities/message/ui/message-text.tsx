import Link from 'next/link';
import type { ReactNode } from 'react';

import type { MessageMentionResponse, UserSummaryResponse } from '@/shared/api/generated';
import { getProfilePath } from '@/shared/config/navigation';

type Props = {
  text: string;
  mentions: MessageMentionResponse[];
  mentionedAuthor?: UserSummaryResponse | null;
};

// BE가 mentions를 고를 때 쓰는 규칙(MentionedHandleParser)과 같아야 한다. 주소도 함께 찾아야 주소 안의 @를 건너뛴다.
const URL_OR_MENTION_PATTERN = /(https?:\/\/\S*[^\s.,!?)\]])|@([a-z0-9._-]*[a-z0-9_-])/gi;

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
  const segments: ReactNode[] = [];
  let plainTextStart = 0;

  for (const match of text.matchAll(URL_OR_MENTION_PATTERN)) {
    const [matchedText, url, handle] = match;
    const mentionedUserId = handle && userIdByHandle.get(handle.toLowerCase());
    if (!url && !mentionedUserId) continue;

    segments.push(text.slice(plainTextStart, match.index));
    segments.push(
      mentionedUserId ? (
        <MentionLink key={match.index} userId={mentionedUserId}>
          {matchedText}
        </MentionLink>
      ) : (
        <a
          key={match.index}
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="underline underline-offset-2"
        >
          {url}
        </a>
      ),
    );
    plainTextStart = match.index + matchedText.length;
  }

  return [...segments, text.slice(plainTextStart)];
};
