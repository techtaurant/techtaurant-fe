import { Skeleton } from '@/shared/ui/skeleton';

const LOADING_LABEL = '글을 불러오는 중';
const POST_ROW_COUNT = 3;

export function OwnerPostsSkeleton() {
  return (
    <div role="status" aria-label={LOADING_LABEL}>
      {Array.from({ length: POST_ROW_COUNT }, (_, index) => (
        <div key={index} className="border-border flex gap-3 border-b p-4">
          <Skeleton className="w-28 shrink-0 md:w-44" />
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <Skeleton className="h-4 w-40 max-w-full" />
            <Skeleton className="h-7 w-full" />
            <Skeleton className="h-4 w-3/4" />
          </div>
        </div>
      ))}
    </div>
  );
}
