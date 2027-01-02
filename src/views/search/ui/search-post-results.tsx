'use client';

import { useGetSearchPostList } from '@/entities/search';
import { SEARCH_PAGE_SIZE } from '@/views/search/config/constants';
import type { ResultTabId } from '@/views/search/model/search-tabs';
import { summarizePostResult } from '@/views/search/model/summarize-search-result';
import { SearchPagedResults } from '@/views/search/ui/search-paged-results';

type Props = {
  keyword: string;
  onOpenTab: (tab: ResultTabId) => void;
};

export function SearchPostResults({ keyword, onOpenTab }: Props) {
  const list = useGetSearchPostList({ keyword, size: SEARCH_PAGE_SIZE });

  return (
    <SearchPagedResults
      tab="posts"
      keyword={keyword}
      list={list}
      summarize={summarizePostResult}
      onOpenTab={onOpenTab}
    />
  );
}
