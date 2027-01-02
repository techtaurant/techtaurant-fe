import { PageColumn } from '@/shared/ui/page-column';
import { Skeleton } from '@/shared/ui/skeleton';

const LOADING_LABEL = '방을 불러오는 중';

export function RoomDetailSkeleton() {
  return (
    <div role="status" aria-label={LOADING_LABEL} className="flex-1">
      <PageColumn>
        <div className="flex flex-col gap-4">
          <Skeleton className="h-10 w-48" />
          <Skeleton className="h-5 w-72 max-w-full" />
          <Skeleton className="h-10 w-56" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      </PageColumn>
    </div>
  );
}
