import type { SearchResultSummary } from '@/views/search/model/summarize-search-result';

type Props = SearchResultSummary['mark'];

export function SearchResultMark({ icon: Icon }: Props) {
  return (
    <span aria-hidden className="bg-accent rounded-card flex size-12 items-center justify-center">
      <Icon className="size-5" />
    </span>
  );
}
