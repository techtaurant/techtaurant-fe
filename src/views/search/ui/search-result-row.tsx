import Link from 'next/link';

import { Item, ItemContent, ItemDescription, ItemMedia, ItemTitle } from '@/shared/ui/item';
import type { SearchResultSummary } from '@/views/search/model/summarize-search-result';
import { SearchHighlightedText } from '@/views/search/ui/search-highlighted-text';
import { SearchResultMark } from '@/views/search/ui/search-result-mark';

type Props = {
  result: SearchResultSummary;
  keyword: string;
};

export function SearchResultRow({ result: { href, title, excerpt, metaText, mark }, keyword }: Props) {
  return (
    <Item render={<Link href={href} />}>
      <ItemMedia>
        <SearchResultMark mark={mark} />
      </ItemMedia>
      <ItemContent className="min-w-0">
        <ItemTitle>
          <SearchHighlightedText text={title} keyword={keyword} />
        </ItemTitle>
        {excerpt && (
          <ItemDescription data-testid="search-result-snippet">
            {excerpt.isCutAtStart && '… '}
            <SearchHighlightedText text={excerpt.text} keyword={keyword} />
            {excerpt.isCutAtEnd && ' …'}
          </ItemDescription>
        )}
        <p className="text-meta text-muted-foreground truncate">{metaText}</p>
      </ItemContent>
    </Item>
  );
}
