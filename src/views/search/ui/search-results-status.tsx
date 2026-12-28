import type { ReactNode } from 'react';

import { LoadErrorState } from '@/shared/ui/load-error-state';

const LOAD_ERROR_TITLE = '검색 결과를 불러오지 못했어요.';

type Props = {
  children: ReactNode;
  isError: boolean;
  isLoading: boolean;
  isEmpty: boolean;
  onRetry: () => void;
};

export function SearchResultsStatus({ children, isError, isLoading, isEmpty, onRetry }: Props) {
  if (isError) {
    return (
      <div className="py-14">
        <LoadErrorState title={LOAD_ERROR_TITLE} onRetry={onRetry} />
      </div>
    );
  }

  if (isLoading) {
    return <p className="text-muted-foreground py-20 text-center text-sm">검색 결과를 불러오는 중입니다.</p>;
  }

  if (isEmpty) {
    return <p className="text-muted-foreground py-20 text-center text-sm">검색 결과가 없습니다.</p>;
  }

  return children;
}
