import { PageColumn } from '@/shared/ui/page-column';
import { Skeleton } from '@/shared/ui/skeleton';

const LOADING = '링크를 불러오는 중';

export function LinkDetailSkeleton() {
  return (
    <div role="status" aria-label={LOADING} aria-busy className="pt-8 pb-6 md:pt-16">
      <PageColumn inset="gutter">
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:gap-6">
            <div className="rounded-card size-32 shrink-0 overflow-hidden">
              <Skeleton className="size-full" />
            </div>
            <div className="flex flex-1 flex-col gap-3">
              <Skeleton className="h-8 w-3/4" />
              <Skeleton className="h-4 w-1/2" />
            </div>
          </div>
          <Skeleton className="h-4 w-full" />
          <div className="h-12 w-full overflow-hidden rounded-full md:h-10 md:w-32">
            <Skeleton className="size-full" />
          </div>
        </div>
      </PageColumn>
    </div>
  );
}
