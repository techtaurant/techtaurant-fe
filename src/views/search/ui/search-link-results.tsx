'use client';

import { useGetSearchLinkList } from '@/entities/search';
import { SEARCH_PAGE_SIZE } from '@/views/search/config/constants';
import type { ResultTabId } from '@/views/search/model/search-tabs';
import { summarizeLinkResult } from '@/views/search/model/summarize-search-result';
import { SearchPagedResults } from '@/views/search/ui/search-paged-results';

type Props = {
  keyword: string;
  onOpenTab: (tab: ResultTabId) => void;
};

export function SearchLinkResults({ keyword, onOpenTab }: Props) {
  const list = useGetSearchLinkList({ params: { keyword, size: SEARCH_PAGE_SIZE } });

  return (
    <SearchPagedResults
      tab="links"
      keyword={keyword}
      list={list}
      summarize={summarizeLinkResult}
      onOpenTab={onOpenTab}
    />
  );
}
