import { type ReactNode, useEffect, useEffectEvent, useState } from 'react';

import { useGetMessageReplies } from '@/entities/message/api/use-get-message-replies';
import { buildReplyEntries, type ReplyEntry } from '@/entities/message/lib/build-reply-entries';
import type { RenderMessageRow } from '@/entities/message/ui/message-row';
import type { MessageResponse } from '@/shared/api/generated';
import { Button } from '@/shared/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/shared/ui/collapsible';
import { toast } from '@/shared/ui/toast';

const PREVIEW_COUNT = 2;
const REPLY_PAGE_SIZE = 100;

type Props = {
  rootMessageId: string;
  parentId: string;
  replies: MessageResponse[];
  total: number;
  renderRow: RenderMessageRow;
  recordView: () => void;
  reportExpansion: (expanded: boolean) => void;
};

function useReplyList({ rootMessageId, parentId, replies, total, recordView, reportExpansion }: Props) {
  const depth = parentId === rootMessageId ? 1 : 2;
  const [status, setStatus] = useState<'closed' | 'requested' | 'failed'>('closed');
  const wantsExpanded = status === 'requested';
  const preview = buildReplyEntries(replies, parentId, depth);
  const incomplete = preview.length < total;
  const needsReplies = wantsExpanded && incomplete;
  const { data, hasNextPage, isFetching, isError, fetchNextPage, refetch } = useGetMessageReplies({
    rootMessageId,
    messageId: parentId,
    size: REPLY_PAGE_SIZE,
    enabled: needsReplies,
  });

  const loaded = data !== undefined && !hasNextPage;
  const isExpanded = wantsExpanded && (!incomplete || loaded);
  if (needsReplies && !loaded && isError && !isFetching) setStatus('failed');

  useEffect(() => {
    if (status === 'failed') toast.error('답글을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.');
  }, [status]);

  useEffect(() => {
    if (needsReplies && !isFetching && !isError && hasNextPage) {
      void fetchNextPage({ cancelRefetch: false });
    }
  }, [needsReplies, isFetching, isError, hasNextPage, fetchNextPage]);

  const visibleExpansion = isExpanded && total > PREVIEW_COUNT;
  const report = useEffectEvent(reportExpansion);
  useEffect(() => {
    if (!visibleExpansion) return;
    report(true);
    return () => report(false);
  }, [visibleExpansion]);

  const toggle = (open: boolean) => {
    if (open) {
      if (wantsExpanded) return;
      recordView();
      if (incomplete && isError) void refetch({ cancelRefetch: false });
    }
    setStatus(open ? 'requested' : 'closed');
  };

  const fetched = loaded ? buildReplyEntries(data, parentId, depth) : undefined;
  const entries = fetched ? selectEntries(preview, fetched, depth, needsReplies) : preview;
  return { depth, entries, isExpanded, toggle } as const;
}

function selectEntries(preview: ReplyEntry[], fetched: ReplyEntry[], depth: 1 | 2, useFetched: boolean) {
  const entries = useFetched ? fetched : preview;
  if (depth === 2) return entries;

  // 1단을 접어도 이미 받은 2단을 유지한다. 새 thread에 2단 전체가 들어오면 그것을 우선한다.
  const byId = new Map(fetched.map((entry) => [entry.reply.id, entry]));
  for (const entry of preview) {
    if (entry.nestedReplies.length === entry.reply.replyCount) byId.set(entry.reply.id, entry);
  }
  return entries.map((entry) => {
    const full = byId.get(entry.reply.id);
    if (!full || full.nestedReplies.length !== full.reply.replyCount) return entry;
    if (full.reply.replyCount !== entry.reply.replyCount) return useFetched ? full : entry;
    return { reply: entry.reply, nestedReplies: full.nestedReplies };
  });
}

export function MessageReplyList(props: Props) {
  const { rootMessageId, parentId, total, renderRow } = props;
  const { depth, entries, isExpanded, toggle } = useReplyList(props);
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
            recordView={props.recordView}
            reportExpansion={props.reportExpansion}
          />
        )}
      </ReplyIndent>
    );
  };

  return (
    <Collapsible open={isExpanded} onOpenChange={toggle}>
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
