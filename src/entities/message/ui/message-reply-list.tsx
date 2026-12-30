import { type ReactNode, useState } from 'react';

import { useGetMessageReplies } from '@/entities/message/api/use-get-message-replies';
import { buildReplyEntries, type ReplyEntry } from '@/entities/message/lib/build-reply-entries';
import type { RenderMessageRow } from '@/entities/message/ui/message-row';
import type { MessageResponse } from '@/shared/api/generated';
import { Button } from '@/shared/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/shared/ui/collapsible';

const PREVIEW_COUNT = 2;
const REPLY_PAGE_SIZE = 100;

type Props = {
  rootMessageId: string;
  parentId: string;
  replies: MessageResponse[];
  total: number;
  renderRow: RenderMessageRow;
};

function useReplyList({ rootMessageId, parentId, replies, total }: Props) {
  const depth = parentId === rootMessageId ? 1 : 2;
  const [wantsExpanded, setWantsExpanded] = useState(false);
  const preview = buildReplyEntries(replies, parentId, depth);
  const needsReplies = wantsExpanded && preview.length < total;
  const { data } = useGetMessageReplies({
    rootMessageId,
    messageId: parentId,
    size: REPLY_PAGE_SIZE,
    enabled: needsReplies,
  });

  const entries = needsReplies && data ? buildReplyEntries(data, parentId, depth) : preview;
  const isExpanded = wantsExpanded && (!needsReplies || !!data);
  return { depth, entries, isExpanded, setWantsExpanded } as const;
}

export function MessageReplyList(props: Props) {
  const { rootMessageId, parentId, total, renderRow } = props;
  const { depth, entries, isExpanded, setWantsExpanded } = useReplyList(props);
  const hasMore = total > PREVIEW_COUNT;

  const renderEntry = ({ reply, nestedReplies }: ReplyEntry, index: number) => {
    const hasNestedReplies = depth === 1 && reply.replyCount > 0;
    return (
      <ReplyIndent
        key={reply.id}
        depth={depth}
        replyId={reply.id}
        hasFollowingRow={hasMore || index < entries.length - 1}
      >
        {renderRow({
          message: reply,
          hasThreadLine: hasNestedReplies,
          mentionedAuthor: reply.parentMessageId === parentId ? undefined : reply.parentAuthor,
        })}
        {hasNestedReplies && (
          <MessageReplyList
            rootMessageId={rootMessageId}
            parentId={reply.id}
            replies={nestedReplies}
            total={reply.replyCount}
            renderRow={renderRow}
          />
        )}
      </ReplyIndent>
    );
  };

  return (
    <Collapsible open={isExpanded} onOpenChange={setWantsExpanded}>
      {entries.slice(0, PREVIEW_COUNT).map(renderEntry)}
      {hasMore && (
        <>
          <CollapsibleContent>{entries.slice(PREVIEW_COUNT).map(renderEntry)}</CollapsibleContent>
          <ReplyIndent hasFollowingRow={false}>
            <CollapsibleTrigger render={<Button variant="ghost" />}>
              {isExpanded ? '답글 접기' : `답글 ${total - PREVIEW_COUNT}개 더 보기`}
            </CollapsibleTrigger>
          </ReplyIndent>
        </>
      )}
    </Collapsible>
  );
}

type ReplyIndentProps = {
  depth?: 1 | 2;
  replyId?: string;
  hasFollowingRow: boolean;
  children: ReactNode;
};

function ReplyIndent({ depth, replyId, hasFollowingRow, children }: ReplyIndentProps) {
  return (
    <div
      data-testid={depth ? 'message-reply' : undefined}
      data-reply-depth={depth}
      data-reply-id={replyId}
      className="relative pl-6"
    >
      <span
        aria-hidden
        data-testid="reply-connector"
        className="border-accent absolute top-0 left-4.25 h-4.5 w-1.75 rounded-bl-lg border-b-2 border-l-2"
      />
      {hasFollowingRow && <span aria-hidden className="bg-accent absolute inset-y-0 left-4.25 w-0.5" />}
      {children}
    </div>
  );
}
