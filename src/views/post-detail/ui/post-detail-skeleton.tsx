import { PageColumn } from '@/shared/ui/page-column';
import { Skeleton } from '@/shared/ui/skeleton';
import { PostDetailCover } from '@/views/post-detail/ui/post-detail-cover';

const LOADING_LABEL = '글을 불러오는 중';

export function PostDetailSkeleton() {
  return (
    <div role="status" aria-label={LOADING_LABEL} className="flex w-full flex-col">
      <PostDetailCover />
      <PageColumn inset="gutter">
        <div className="flex flex-col gap-4">
          <Skeleton className="h-4 w-48" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-2/3" />
          <div className="flex items-center gap-3">
            <div className="size-8 shrink-0 overflow-hidden rounded-full">
              <Skeleton className="size-full" />
            </div>
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-3 w-40" />
            </div>
          </div>
          <div className="flex flex-col gap-3 pt-8">
            <Skeleton className="h-5 w-full" />
            <Skeleton className="h-5 w-full" />
            <Skeleton className="h-5 w-4/5" />
          </div>
        </div>
      </PageColumn>
    </div>
  );
}
