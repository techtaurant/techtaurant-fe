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
  threadVersion: string;
  readingAll?: boolean;
  parentId: string;
  replies: MessageResponse[];
  total: number;
  renderRow: RenderMessageRow;
  recordView: () => void;
  reportExpansion: (expanded: boolean) => void;
};

function useReplyList(props: Props) {
  const { rootMessageId, parentId, replies, total, recordView, reportExpansion } = props;
  const depth = parentId === rootMessageId ? 1 : 2;
  const [status, setStatus] = useState<'closed' | 'requested' | 'open' | 'failed'>('closed');
  const isExpanded = status === 'open';
  const wantsExpanded = status === 'requested' || isExpanded;
  const preview = buildReplyEntries(replies, parentId, depth);
  const incomplete = preview.length < total;
  // 1단을 다시 읽으면 2단도 함께 오므로 같은 답글을 따로 요청하지 않는다.
  const needsReplies = wantsExpanded && incomplete && !props.readingAll;
  const { data, hasNextPage, isFetching, isError, fetchNextPage, refetch } = useGetMessageReplies({
    rootMessageId,
    messageId: parentId,
    threadVersion: props.threadVersion,
    size: REPLY_PAGE_SIZE,
    enabled: needsReplies,
  });

  const loaded = data !== undefined && !hasNextPage;
  // 처음 펼칠 때만 마지막 쪽을 기다린다. 갱신 중에는 새 미리보기를 펼친 채 보여 준다.
  if (status === 'requested' && (!incomplete || loaded)) setStatus('open');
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
      if (incomplete && !props.readingAll && isError) void refetch({ cancelRefetch: false });
    }
    setStatus(open ? 'requested' : 'closed');
  };

  // 지금 받은 thread에서 읽은 전체 목록은 접어도 유지하고, 표시할 행 수만 줄인다.
  const entries = loaded && incomplete ? buildReplyEntries(data, parentId, depth) : preview;
  return { depth, entries, isExpanded, toggle, readingAll: depth === 1 && needsReplies && !loaded } as const;
}

export function MessageReplyList(props: Props) {
  const { rootMessageId, parentId, total, renderRow } = props;
  const { depth, entries, isExpanded, toggle, readingAll } = useReplyList(props);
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
            threadVersion={props.threadVersion}
            readingAll={readingAll}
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
