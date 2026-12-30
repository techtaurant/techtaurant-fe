import { cn } from '@/shared/lib/cn';
import { Observer } from '@/shared/ui/intersection-observer';
import type { SearchResultSummary } from '@/views/search/model/summarize-search-result';
import { SearchResultRow } from '@/views/search/ui/search-result-row';

type Props = {
  results: SearchResultSummary[];
  keyword: string;
  isRefreshing: boolean;
  hasNextPage: boolean;
  onLoadNextPage: () => void;
};

export function SearchResultList({ results, keyword, isRefreshing, hasNextPage, onLoadNextPage }: Props) {
  return (
    <div>
      <ul
        data-testid="search-results-posts"
        className={cn('-mx-3 flex flex-col transition-opacity', isRefreshing && 'opacity-60')}
      >
        {results.map((result) => (
          <li key={result.id}>
            <SearchResultRow result={result} keyword={keyword} />
          </li>
        ))}
      </ul>
      {/* 다음 쪽을 받고도 목록 끝이 계속 보이면 이어서 부르도록, 받을 때마다 끝을 새로 지켜본다. */}
      {hasNextPage && <Observer key={results.length} onEnter={onLoadNextPage} />}
    </div>
  );
}
