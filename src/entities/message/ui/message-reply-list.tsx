import { type ReactNode, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';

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
  threadReplies: MessageResponse[];
  previousReplies?: MessageResponse[];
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
  const query = useGetMessageReplies({
    rootMessageId,
    messageId: parentId,
    size: REPLY_PAGE_SIZE,
    enabled: needsReplies,
  });

  // 미리보기가 바뀐 시점의 캐시와, 그 뒤 도착한 조회 결과를 구분한다.
  const { data, dataUpdatedAt, hasNextPage, isFetching, isError, fetchNextPage, refetch } = query;
  const snapshot = { replies: props.threadReplies, dataUpdatedAt, errors: query.errorUpdateCount };
  const [source, setSource] = useState({ ...snapshot, refreshing: false });
  if (source.replies !== props.threadReplies) setSource({ ...snapshot, refreshing: needsReplies });
  const loaded = data !== undefined && !hasNextPage;
  // 처음 펼칠 때만 마지막 쪽을 기다린다. 갱신 중에는 새 미리보기를 펼친 채 보여 준다.
  if (status === 'requested' && (!incomplete || loaded)) setStatus('open');
  if (status === 'requested' && needsReplies && !loaded && isError && !isFetching) setStatus('failed');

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

  const fetchedAfterPreview = loaded && dataUpdatedAt !== source.dataUpdatedAt;
  const available = loaded || isExpanded ? data : undefined;
  const { entries, previous } = mergeWithPreview(props, depth, preview, fetchedAfterPreview, available);
  // 새 묶음을 받은 직후에는 1단 조회가 시작되기 전에도 2단이 먼저 요청하지 않게 한다.
  const waiting = source.refreshing && !fetchedAfterPreview && source.errors === query.errorUpdateCount;
  const readingAll = depth === 1 && needsReplies && (waiting || isFetching || (!loaded && !isError));
  return { depth, entries, previous, status, toggle, readingAll } as const;
}

function mergeWithPreview(props: Props, depth: 1 | 2, preview: ReplyEntry[], newer: boolean, data?: MessageResponse[]) {
  const previous = new Map<string, MessageResponse[]>();
  const cached = data ?? props.previousReplies;
  if (!cached || preview.length >= props.total) return { entries: preview, previous };
  const fetched = buildReplyEntries(cached, props.parentId, depth);
  if (newer) return { entries: fetched, previous };
  if (!fetched.length) return { entries: preview, previous };

  // 새 미리보기를 먼저 놓고, 다시 읽는 동안 그 밖의 행과 하위 목록을 유지한다.
  const ids = new Set(preview.map(({ reply }) => reply.id));
  const entries = [...preview, ...fetched.filter(({ reply }) => !ids.has(reply.id))].slice(0, props.total);
  if (depth === 1) {
    for (const entry of fetched) previous.set(entry.reply.id, entry.nestedReplies);
  }
  return { entries, previous };
}

export function MessageReplyList(props: Props) {
  const { rootMessageId, parentId, total, renderRow } = props;
  const { depth, entries, previous, status, toggle, readingAll } = useReplyList(props);
  const isExpanded = status === 'open';
  const hasMore = total > PREVIEW_COUNT;
  const trigger = useRef<HTMLButtonElement>(null);
  const pressedPosition = useRef<{ viewport: Element; scrollTop: number; buttonTop: number } | null>(null);

  // 답글이 버튼 위에 붙거나 빠진 뒤, 누른 위치만큼 대화 칸을 보정한다.
  useLayoutEffect(() => {
    if (status === 'requested') return;
    const button = trigger.current;
    const position = pressedPosition.current;
    pressedPosition.current = null;
    if (status === 'failed' || !button || !position) return;
    const { viewport, scrollTop, buttonTop } = position;
    const frame = requestAnimationFrame(() => {
      if (status === 'open' && viewport.scrollTop !== scrollTop) return;
      viewport.scrollTop += button.getBoundingClientRect().top - buttonTop;
    });
    return () => cancelAnimationFrame(frame);
  }, [status]);

  const toggleAtButton = (open: boolean) => {
    if (open && status === 'requested') return;
    const button = trigger.current;
    const viewport = button?.closest('[data-slot="message-scroller-viewport"]');
    if (button && viewport) {
      const buttonTop = button.getBoundingClientRect().top;
      pressedPosition.current = { viewport, scrollTop: viewport.scrollTop, buttonTop };
    }
    toggle(open);
  };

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
            threadReplies={props.threadReplies}
            previousReplies={previous.get(reply.id)}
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
    <Collapsible open={isExpanded} onOpenChange={toggleAtButton}>
      {entries.slice(0, PREVIEW_COUNT).map(renderEntry)}
      {hasMore && (
        <>
          <CollapsibleContent>{entries.slice(PREVIEW_COUNT).map(renderEntry)}</CollapsibleContent>
          <ReplyIndent hasFollowingRow={false}>
            <CollapsibleTrigger ref={trigger} render={<Button variant="ghost" />}>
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
