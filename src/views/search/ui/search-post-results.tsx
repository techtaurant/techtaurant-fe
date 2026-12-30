'use client';

import { useGetSearchPostList } from '@/entities/search';
import { SEARCH_PAGE_SIZE } from '@/views/search/config/constants';
import { summarizePostResult } from '@/views/search/model/summarize-search-result';
import { SearchPagedResults } from '@/views/search/ui/search-paged-results';

type Props = {
  keyword: string;
};

export function SearchPostResults({ keyword }: Props) {
  const list = useGetSearchPostList({ keyword, size: SEARCH_PAGE_SIZE });

  return <SearchPagedResults tab="posts" keyword={keyword} list={list} summarize={summarizePostResult} />;
}
