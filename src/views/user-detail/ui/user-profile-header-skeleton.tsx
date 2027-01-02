import { Skeleton } from '@/shared/ui/skeleton';

const LOADING_LABEL = '프로필을 불러오는 중';

export function UserProfileHeaderSkeleton() {
  return (
    <div
      role="status"
      aria-label={LOADING_LABEL}
      className="px-page-gutter flex w-full flex-col gap-4 pt-6 pb-4 md:px-6"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-5 w-24" />
        </div>
        <div className="size-20 overflow-hidden rounded-full">
          <Skeleton className="size-full" />
        </div>
      </div>
      <Skeleton className="h-6 w-full" />
      <Skeleton className="h-5 w-24" />
    </div>
  );
}
