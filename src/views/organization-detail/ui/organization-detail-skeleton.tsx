import { Skeleton } from '@/shared/ui/skeleton';
import { OwnerTabListSkeleton } from '@/widgets/owner-page';

const LOADING_LABEL = '조직을 불러오는 중';

export function OrganizationDetailSkeleton() {
  return (
    <div role="status" aria-label={LOADING_LABEL}>
      <div className="px-page-gutter flex w-full flex-col gap-4 pt-6 pb-4 md:px-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <Skeleton className="h-8 w-40" />
            <Skeleton className="h-5 w-48" />
          </div>
          <div className="size-20 overflow-hidden rounded-full">
            <Skeleton className="size-full" />
          </div>
        </div>
        <Skeleton className="h-6 w-full" />
        <Skeleton className="h-5 w-24" />
        <div className="flex h-14 items-end md:h-12">
          <Skeleton className="h-12 w-full md:h-10" />
        </div>
      </div>
      <OwnerTabListSkeleton />
    </div>
  );
}
