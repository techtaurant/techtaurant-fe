import type { UseInfiniteQueryResult } from '@tanstack/react-query';

import { Observer } from '@/shared/ui/intersection-observer';
import type { ResultTabId } from '@/views/search/model/search-tabs';
import type { SearchResultSummary } from '@/views/search/model/summarize-search-result';
import { SearchResultList } from '@/views/search/ui/search-result-list';
import { SearchResultsStatus } from '@/views/search/ui/search-results-status';

type Props<Result> = {
  tab: ResultTabId;
  keyword: string;
  list: UseInfiniteQueryResult<Result[], unknown>;
  summarize: (result: Result) => SearchResultSummary;
  onOpenTab: (tab: ResultTabId) => void;
};

// 종류 하나의 결과를 끝까지 이어 보인다. 종류마다 다른 것은 읽는 API와 줄에 보일 값뿐이다.
export function SearchPagedResults<Result>({ tab, keyword, list, summarize, onOpenTab }: Props<Result>) {
  const { data = [], fetchNextPage, hasNextPage, isError, isPending, isPlaceholderData, isRefetching, refetch } = list;
  const isEmpty = data.length === 0;
  const readNextPage = () => {
    fetchNextPage({ cancelRefetch: false });
  };

  return (
    <SearchResultsStatus
      keyword={keyword}
      isError={isError && isEmpty}
      // 앞 검색에 맞는 결과가 없었으면 흐리게 둘 결과도 없다.
      isLoading={isPending || (isPlaceholderData && isEmpty)}
      isEmpty={isEmpty}
      onRetry={refetch}
      tab={tab}
      onOpenTab={onOpenTab}
    >
      <div>
        <SearchResultList tab={tab} results={data.map(summarize)} keyword={keyword} isRefreshing={isPlaceholderData} />
        {/* 끝이 계속 보이면 알림이 다시 오지 않으므로, 결과가 늘거나 다시 읽기가 끝나면 끝을 새로 지켜본다. */}
        {hasNextPage && <Observer key={`${data.length}-${isRefetching}`} onEnter={readNextPage} />}
      </div>
    </SearchResultsStatus>
  );
}
