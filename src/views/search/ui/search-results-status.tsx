import type { ReactNode } from 'react';

import { LoadErrorState } from '@/shared/ui/load-error-state';
import { Skeleton } from '@/shared/ui/skeleton';
import type { ResultTabId, SearchTabId } from '@/views/search/model/search-tabs';
import { SearchNoResults } from '@/views/search/ui/search-no-results';

const LOADING_LABEL = '검색 결과를 불러오는 중';
const LOAD_ERROR_TITLE = '검색 결과를 불러오지 못했어요.';
const SKELETON_ROW_COUNT = 5;

type Props = {
  children: ReactNode;
  keyword: string;
  isError: boolean;
  isLoading: boolean;
  isEmpty: boolean;
  onRetry: () => void;
  tab: SearchTabId;
  onOpenTab: (tab: ResultTabId) => void;
};

export function SearchResultsStatus({
  children,
  keyword,
  isError,
  isLoading,
  isEmpty,
  onRetry,
  tab,
  onOpenTab,
}: Props) {
  if (isError) {
    return (
      <div className="py-14">
        <LoadErrorState title={LOAD_ERROR_TITLE} onRetry={onRetry} />
      </div>
    );
  }

  if (isLoading) return <SearchResultsSkeleton />;

  if (isEmpty) return <SearchNoResults keyword={keyword} tab={tab} onOpenTab={onOpenTab} />;

  return children;
}

function SearchResultsSkeleton() {
  return (
    <div role="status" aria-label={LOADING_LABEL} className="flex flex-col">
      {Array.from({ length: SKELETON_ROW_COUNT }, (_, index) => (
        <div key={index} className="flex gap-2.5 py-2.5">
          <Skeleton className="size-12 shrink-0" />
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <Skeleton className="h-4 w-60 max-w-full" />
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-3 w-32" />
          </div>
        </div>
      ))}
    </div>
  );
}
