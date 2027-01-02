'use client';

import Link from 'next/link';

import type { DraftListItemResponse } from '@/shared/api/generated';
import { getDraftEditPath } from '@/shared/config/navigation';
import { cn } from '@/shared/lib/cn';
import { formatDisplayTime } from '@/shared/lib/format-date';
import { extractPostPlainText } from '@/shared/lib/markdown/extract-post-plain-text';
import { Button, buttonVariants } from '@/shared/ui/legacy-button';
import { useOpenPostWriteDraftDeleteConfirmModal } from '@/views/post-write/lib/use-open-post-write-draft-delete-confirm-modal';

type Props = {
  draft: DraftListItemResponse;
};

const UNTITLED_DRAFT_LABEL = '(제목 없음)';

export function PostWriteDraftListItem({ draft }: Props) {
  const openPostWriteDraftDeleteConfirmModal = useOpenPostWriteDraftDeleteConfirmModal();

  const previewText = draft.contentPreview && extractPostPlainText(draft.contentPreview);

  const handleDeleteButtonClick = () => {
    openPostWriteDraftDeleteConfirmModal(draft.id);
  };

  return (
    <li
      className={cn(
        'border-border bg-background flex items-start gap-3 rounded-xl border p-4 transition-colors',
        'hover:bg-muted/50',
      )}
    >
      <Link
        className={cn(
          buttonVariants({ variant: 'ghost' }),
          'h-auto min-w-0 flex-1 flex-col items-start gap-1.5 px-1 py-0.5 text-left',
          'hover:bg-transparent',
        )}
        href={getDraftEditPath(draft.id)}
      >
        <span className="text-foreground w-full truncate text-base font-semibold">
          {draft.title || UNTITLED_DRAFT_LABEL}
        </span>
        {previewText && (
          <span className="text-muted-foreground line-clamp-2 w-full text-sm font-normal whitespace-normal">
            {previewText}
          </span>
        )}
        <time className="text-muted-foreground text-xs font-normal" dateTime={draft.updatedAt}>
          {formatDisplayTime(draft.updatedAt)}
        </time>
      </Link>

      <Button
        className={cn(
          'bg-form-error-border/15 text-form-error-foreground shrink-0',
          'hover:bg-form-error-border/25 hover:text-form-error-foreground',
        )}
        onClick={handleDeleteButtonClick}
        size="sm"
        variant="ghost"
      >
        삭제
      </Button>
    </li>
  );
}
