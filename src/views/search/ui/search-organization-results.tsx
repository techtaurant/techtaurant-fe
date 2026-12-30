'use client';

import { useGetSearchOrganizationList } from '@/entities/search';
import { SEARCH_PAGE_SIZE } from '@/views/search/config/constants';
import { summarizeOrganizationResult } from '@/views/search/model/summarize-search-result';
import { SearchPagedResults } from '@/views/search/ui/search-paged-results';

type Props = {
  keyword: string;
};

export function SearchOrganizationResults({ keyword }: Props) {
  const list = useGetSearchOrganizationList({ keyword, size: SEARCH_PAGE_SIZE });

  return <SearchPagedResults tab="orgs" keyword={keyword} list={list} summarize={summarizeOrganizationResult} />;
}
