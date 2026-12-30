import Link from 'next/link';

import { cn } from '@/shared/lib/cn';
import { Badge } from '@/shared/ui/badge';
import type { SearchResultSummary } from '@/views/search/model/summarize-search-result';
import { SearchResultMark } from '@/views/search/ui/search-result-mark';

const HEADING = '가장 잘 맞는 결과';

type Props = {
  result: SearchResultSummary;
  typeLabel: string;
  isRefreshing: boolean;
};

export function BestSearchResult({ result: { href, title, metaText, mark }, typeLabel, isRefreshing }: Props) {
  return (
    <section aria-label={HEADING} className="flex flex-col gap-3">
      <h2 className="text-2xl font-bold">{HEADING}</h2>
      <Link
        href={href}
        className={cn(
          'bg-muted hover:bg-accent focus-visible:ring-ring/50 rounded-card flex flex-col gap-4 p-5 transition duration-200 ease-out outline-none focus-visible:ring-3 active:scale-97 motion-reduce:transition-colors motion-reduce:active:scale-100',
          isRefreshing && 'opacity-60',
        )}
      >
        <SearchResultMark mark={mark} size="best" />
        <div className="flex min-w-0 flex-col gap-2">
          <p className="line-clamp-2 text-3xl wrap-anywhere">{title}</p>
          <div className="text-muted-foreground flex items-center gap-2 text-sm">
            <Badge variant="outline">{typeLabel}</Badge>
            <span className="min-w-0 truncate">{metaText}</span>
          </div>
        </div>
      </Link>
    </section>
  );
}
