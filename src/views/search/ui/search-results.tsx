'use client';

import { Search } from 'lucide-react';

import { useGetPostList } from '@/entities/post-list';
import { SearchEmptyState } from '@/views/search/ui/search-empty-state';
import { SearchResultsStatus } from '@/views/search/ui/search-results-status';
import { PostCardList } from '@/widgets/post-card';

const EMPTY_KEYWORD_TITLE = '무엇을 찾고 있나요?';
const EMPTY_KEYWORD_DESCRIPTION = '제목이나 본문에 든 낱말로 글을 찾아요.';

type Props = {
  keyword: string;
};

export function SearchResults({ keyword }: Props) {
  const isValidKeyword = keyword.length >= 2 && keyword.length <= 100;

  const {
    data: posts = [],
    isPending,
    isFetching,
    isFetchingNextPage,
    isPlaceholderData,
    isError,
    hasNextPage,
    fetchNextPage,
    refetch,
  } = useGetPostList({
    enabled: isValidKeyword,
    params: { keyword, size: 20 },
  });

  if (!keyword) {
    return <SearchEmptyState icon={Search} title={EMPTY_KEYWORD_TITLE} description={EMPTY_KEYWORD_DESCRIPTION} />;
  }

  if (!isValidKeyword) {
    return (
      <p className="text-muted-foreground py-20 text-center text-sm">검색어는 2자 이상 100자 이하로 입력해주세요.</p>
    );
  }

  return (
    <section>
      <SearchResultsStatus
        isError={isError && posts.length === 0}
        isLoading={isPending || isPlaceholderData}
        isEmpty={posts.length === 0}
        onRetry={refetch}
      >
        <PostCardList
          posts={posts}
          hasNextPage={hasNextPage}
          isFetching={isFetching}
          isFetchingNextPage={isFetchingNextPage}
          fetchNextPage={fetchNextPage}
          className="flex flex-col gap-6 opacity-100"
        />
      </SearchResultsStatus>
    </section>
  );
}
