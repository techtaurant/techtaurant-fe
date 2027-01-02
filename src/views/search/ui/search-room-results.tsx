'use client';

import { useGetSearchRoomList } from '@/entities/search';
import { SEARCH_PAGE_SIZE } from '@/views/search/config/constants';
import type { ResultTabId } from '@/views/search/model/search-tabs';
import { summarizeRoomResult } from '@/views/search/model/summarize-search-result';
import { SearchPagedResults } from '@/views/search/ui/search-paged-results';

type Props = {
  keyword: string;
  onOpenTab: (tab: ResultTabId) => void;
};

export function SearchRoomResults({ keyword, onOpenTab }: Props) {
  const list = useGetSearchRoomList({ params: { keyword, size: SEARCH_PAGE_SIZE } });

  return (
    <SearchPagedResults
      tab="rooms"
      keyword={keyword}
      list={list}
      summarize={summarizeRoomResult}
      onOpenTab={onOpenTab}
    />
  );
}
