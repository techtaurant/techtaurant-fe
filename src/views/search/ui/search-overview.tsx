import { useGetSearchSummary } from '@/entities/search';
import { Button } from '@/shared/ui/button';
import { countSearchResults, RESULT_TABS, type ResultTabId } from '@/views/search/model/search-tabs';
import { summarizeSearchGroups } from '@/views/search/model/summarize-search-result';
import { SearchResultList } from '@/views/search/ui/search-result-list';
import { SearchResultsStatus } from '@/views/search/ui/search-results-status';

type Props = {
  keyword: string;
  onOpenTab: (tab: ResultTabId) => void;
};

export function SearchOverview({ keyword, onOpenTab }: Props) {
  const { data: summary, isError, isPending, isPlaceholderData, refetch } = useGetSearchSummary(keyword);
  const resultCounts = summary && countSearchResults(summary);
  const resultGroups = summary && summarizeSearchGroups(summary);
  const isEmpty = !resultCounts?.all;

  return (
    <SearchResultsStatus
      keyword={keyword}
      isError={isError && !summary}
      isLoading={isPending || (isPlaceholderData && isEmpty)}
      isEmpty={isEmpty}
      onRetry={refetch}
    >
      <div className="flex flex-col gap-12">
        {resultCounts &&
          resultGroups &&
          RESULT_TABS.filter(({ id }) => resultCounts[id] > 0).map(({ id, label }) => (
            <section key={id} aria-label={label} className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-2xl font-bold">{label}</h2>
                {resultCounts[id] > resultGroups[id].length && (
                  <Button
                    variant="ghost"
                    aria-label={`${label} ${resultCounts[id]}개 모두 보기`}
                    onClick={() => onOpenTab(id)}
                  >
                    모두 보기
                  </Button>
                )}
              </div>
              <SearchResultList
                tab={id}
                results={resultGroups[id]}
                keyword={keyword}
                isRefreshing={isPlaceholderData}
              />
            </section>
          ))}
      </div>
    </SearchResultsStatus>
  );
}
