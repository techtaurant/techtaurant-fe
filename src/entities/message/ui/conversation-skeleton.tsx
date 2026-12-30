import { PageColumn } from '@/shared/ui/page-column';
import { Skeleton } from '@/shared/ui/skeleton';

const LOADING = '대화를 불러오는 중';

function Rows() {
  return (
    <PageColumn inset="gutter">
      <div className="flex flex-col gap-6 pb-4">
        {['first', 'second', 'third'].map((key) => (
          <div key={key} className="flex gap-3">
            <Skeleton className="size-9 shrink-0" />
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-2/3" />
            </div>
          </div>
        ))}
      </div>
    </PageColumn>
  );
}

export function ConversationSkeleton() {
  return (
    <div role="status" aria-label={LOADING} className="flex flex-1 flex-col justify-end">
      <Rows />
    </div>
  );
}

export function PendingConversationSkeleton() {
  return (
    <div
      aria-hidden
      data-testid="pending-conversation-skeleton"
      className="absolute inset-0 hidden flex-col justify-end group-has-data-pending-scroll/message-scroller:flex"
    >
      <Rows />
    </div>
  );
}
