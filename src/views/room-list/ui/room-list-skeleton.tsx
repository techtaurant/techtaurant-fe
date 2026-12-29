import { Skeleton } from '@/shared/ui/skeleton';

const LOADING_LABEL = '방을 불러오는 중';
const ROW_COUNT = 5;

export function RoomListSkeleton() {
  return (
    <div role="status" aria-label={LOADING_LABEL} className="flex flex-col gap-1">
      {Array.from({ length: ROW_COUNT }, (_, index) => (
        <div key={index} className="flex items-center gap-2.5 px-3 py-2.5">
          <Skeleton className="size-10 shrink-0" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-4 w-40 max-w-full" />
            <Skeleton className="h-4 w-20" />
          </div>
        </div>
      ))}
    </div>
  );
}
