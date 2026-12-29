'use client';

import { useGetSearchUserList } from '@/entities/search';
import { SEARCH_PAGE_SIZE } from '@/views/search/config/constants';
import { summarizeUserResult } from '@/views/search/model/summarize-search-result';
import { SearchPagedResults } from '@/views/search/ui/search-paged-results';

type Props = {
  keyword: string;
};

export function SearchUserResults({ keyword }: Props) {
  const list = useGetSearchUserList({ keyword, size: SEARCH_PAGE_SIZE });

  return <SearchPagedResults tab="people" keyword={keyword} list={list} summarize={summarizeUserResult} />;
}
