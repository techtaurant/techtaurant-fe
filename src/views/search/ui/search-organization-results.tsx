'use client';

import { useGetSearchOrganizationList } from '@/entities/search';
import { SEARCH_PAGE_SIZE } from '@/views/search/config/constants';
import type { ResultTabId } from '@/views/search/model/search-tabs';
import { summarizeOrganizationResult } from '@/views/search/model/summarize-search-result';
import { SearchPagedResults } from '@/views/search/ui/search-paged-results';

type Props = {
  keyword: string;
  onOpenTab: (tab: ResultTabId) => void;
};

export function SearchOrganizationResults({ keyword, onOpenTab }: Props) {
  const list = useGetSearchOrganizationList({ keyword, size: SEARCH_PAGE_SIZE });

  return (
    <SearchPagedResults
      tab="orgs"
      keyword={keyword}
      list={list}
      summarize={summarizeOrganizationResult}
      onOpenTab={onOpenTab}
    />
  );
}
