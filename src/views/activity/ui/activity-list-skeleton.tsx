import { Skeleton } from '@/shared/ui/skeleton';

const LOADING_LABEL = '알림을 불러오는 중';

export function ActivityListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div role="status" aria-label={LOADING_LABEL} className="flex flex-col gap-4">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex items-center gap-3 px-3 py-2.5">
          <Skeleton className="size-10 shrink-0" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-3 w-1/2" />
          </div>
        </div>
      ))}
    </div>
  );
}
