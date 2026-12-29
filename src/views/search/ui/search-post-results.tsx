'use client';

import { useGetSearchPostList } from '@/entities/search';
import { summarizePostResult } from '@/views/search/model/summarize-search-result';
import { SearchResultList } from '@/views/search/ui/search-result-list';
import { SearchResultsStatus } from '@/views/search/ui/search-results-status';

const PAGE_SIZE = 20;

type Props = {
  keyword: string;
};

export function SearchPostResults({ keyword }: Props) {
  const {
    data: posts = [],
    fetchNextPage,
    hasNextPage,
    isError,
    isPending,
    isPlaceholderData,
    refetch,
  } = useGetSearchPostList({ keyword, size: PAGE_SIZE });
  const isEmpty = posts.length === 0;

  return (
    <SearchResultsStatus
      keyword={keyword}
      isError={isError && isEmpty}
      // 앞 검색에 맞는 글이 없었으면 흐리게 둘 결과도 없다.
      isLoading={isPending || (isPlaceholderData && isEmpty)}
      isEmpty={isEmpty}
      onRetry={refetch}
    >
      <SearchResultList
        results={posts.map(summarizePostResult)}
        keyword={keyword}
        isRefreshing={isPlaceholderData}
        hasNextPage={hasNextPage}
        onLoadNextPage={() => fetchNextPage({ cancelRefetch: false })}
      />
    </SearchResultsStatus>
  );
}
