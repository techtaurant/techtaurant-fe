import { cn } from '@/shared/lib/cn';
import type { ResultTabId } from '@/views/search/model/search-tabs';
import type { SearchResultSummary } from '@/views/search/model/summarize-search-result';
import { SearchResultRow } from '@/views/search/ui/search-result-row';

type Props = {
  tab: ResultTabId;
  results: SearchResultSummary[];
  keyword: string;
  isRefreshing: boolean;
};

export function SearchResultList({ tab, results, keyword, isRefreshing }: Props) {
  return (
    <ul
      data-testid={`search-results-${tab}`}
      className={cn('-mx-3 flex flex-col transition-opacity', isRefreshing && 'opacity-60')}
    >
      {results.map((result) => (
        <li key={result.id}>
          <SearchResultRow result={result} keyword={keyword} />
        </li>
      ))}
    </ul>
  );
}
