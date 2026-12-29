'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

import { getPostDetailQueryKey, useGetPostLines } from '@/entities/post-detail';
import { usePostLineSelection } from '@/features/post-line-comments/model/use-post-line-selection';
import styles from '@/features/post-line-comments/ui/post-line-layer.module.css';
import { PostContent } from '@/shared/ui/post-content';

type Props = {
  content: string;
  postId: string;
  postUpdatedAt: string;
};

export function PostLineLayer({ content, postId, postUpdatedAt }: Props) {
  const bodyRef = useRef<HTMLDivElement>(null);
  const hasReadAgainRef = useRef(false);
  const queryClient = useQueryClient();
  const { data: postLines } = useGetPostLines(postId);
  const isSameVersion = postLines?.postUpdatedAt === postUpdatedAt;
  const lines = isSameVersion ? postLines.lines : undefined;

  // 글과 줄 목록 중 어느 쪽이 옛것인지 알 수 없어 둘 다 다시 읽는다. 그래도 다르면 더 읽지 않는다.
  useEffect(() => {
    if (!postLines) return;

    const shouldReadAgain = !isSameVersion && !hasReadAgainRef.current;
    hasReadAgainRef.current = !isSameVersion;
    if (shouldReadAgain) void queryClient.invalidateQueries({ queryKey: getPostDetailQueryKey(postId) });
  }, [isSameVersion, postId, postLines, queryClient]);

  useEffect(() => {
    const body = bodyRef.current;
    if (!body || !lines) return;

    const lineIds = new Map(lines.map(({ id, lineNumber }) => [String(lineNumber), id]));
    const sourceLines = body.querySelectorAll<HTMLElement>('[data-source-line]');
    sourceLines.forEach((line) => {
      const lineId = lineIds.get(line.dataset.sourceLine ?? '');
      if (lineId) line.dataset.line = lineId;
    });

    return () => sourceLines.forEach((line) => delete line.dataset.line);
  }, [content, lines]);

  // 위에서 붙인 줄 id로 고를 줄을 찾으므로 그 뒤에 부른다.
  usePostLineSelection({ bodyRef, content, lines });

  return (
    <div ref={bodyRef} className={styles.postLineLayer}>
      <PostContent content={content} />
    </div>
  );
}
