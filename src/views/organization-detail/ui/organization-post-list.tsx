'use client';

import { FileText } from 'lucide-react';
import { useSearchParams } from 'next/navigation';

import { CATEGORY_SEARCH_PARAM, findCategoryByPath, useSearchOrganizationCategories } from '@/entities/category';
import { useGetOrganization } from '@/entities/organization';
import { useGetOrganizationPostList } from '@/entities/post-list';
import { getOrganizationPath } from '@/shared/config/navigation';
import { cn } from '@/shared/lib/cn';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/shared/ui/empty';
import { Observer } from '@/shared/ui/intersection-observer';
import { LoadErrorState } from '@/shared/ui/load-error-state';
import { CategoryWithoutPosts, OwnerPostRow, OwnerPostsSkeleton } from '@/widgets/owner-page';

const LIST_LABEL = '조직 글';
const LOAD_ERROR_TITLE = '글을 불러오지 못했어요.';
const EMPTY_TITLE = '아직 발행한 글이 없어요';
const EMPTY_DESCRIPTION = '멤버가 조직으로 발행한 글이 여기에 모여요.';

type Props = {
  organizationId: string;
  isOrganizationPending?: boolean;
};

export function OrganizationPostList({ organizationId, isOrganizationPending }: Props) {
  const selectedCategoryPath = useSearchParams().get(CATEGORY_SEARCH_PARAM);
  const { data: organization } = useGetOrganization(organizationId);
  const { data: categories, isFetched, isFetching, refetch } = useSearchOrganizationCategories(organizationId);

  if (!selectedCategoryPath) {
    return (
      <PostListInCategory
        organizationId={organizationId}
        isOrganizationPending={isOrganizationPending}
        emptyState={<OrganizationWithoutPosts />}
      />
    );
  }
  if (isOrganizationPending) return null;
  if (organization?.postCount === 0) return <OrganizationWithoutPosts />;
  if (!isFetched) return <OwnerPostsSkeleton />;
  if (!categories) {
    return <LoadErrorState title={LOAD_ERROR_TITLE} onRetry={() => refetch()} retryDisabled={isFetching} />;
  }

  const selectedCategory = findCategoryByPath(categories, selectedCategoryPath);
  const categoryWithoutPosts = (
    <CategoryWithoutPosts owner={{ label: organization?.name ?? '', href: getOrganizationPath(organizationId) }} />
  );
  if (!selectedCategory) return categoryWithoutPosts;

  return (
    <PostListInCategory
      organizationId={organizationId}
      categoryId={selectedCategory.id}
      emptyState={categoryWithoutPosts}
    />
  );
}

type PostListInCategoryProps = Props & {
  // 없으면 조직의 모든 글을 보인다.
  categoryId?: string;
  emptyState: React.ReactNode;
};

function PostListInCategory({
  organizationId,
  isOrganizationPending,
  categoryId,
  emptyState,
}: PostListInCategoryProps) {
  const {
    data: posts,
    fetchNextPage,
    hasNextPage,
    isFetching,
    isFetchNextPageError,
    isFetched,
    isRefetching,
    isPlaceholderData,
    refetch,
  } = useGetOrganizationPostList(organizationId, categoryId);

  const loadNextPage = () => {
    if (isFetching) return;
    fetchNextPage({ cancelRefetch: false });
  };

  if (isOrganizationPending) return null;
  // 첫 실패 뒤 다시 요청하면 이전 카테고리의 글이 임시 데이터로 돌아온다.
  const isRetrying = isPlaceholderData && isFetched;
  if (isRetrying || (!posts && isFetched)) {
    return <LoadErrorState title={LOAD_ERROR_TITLE} onRetry={() => refetch()} retryDisabled={isFetching} />;
  }
  if (!posts || (isPlaceholderData && posts.length === 0)) return <OwnerPostsSkeleton />;
  if (posts.length === 0) return emptyState;

  return (
    <>
      <ul aria-label={LIST_LABEL} className={cn('flex flex-col transition-opacity', isPlaceholderData && 'opacity-50')}>
        {posts.map((post) => (
          <li key={post.id}>
            <OwnerPostRow post={post} isAuthorShown />
          </li>
        ))}
      </ul>
      {/* 실패한 뒤에도 목록의 끝을 지켜보면 보이는 동안 계속 다시 부르므로, 다시 부르는 것은 버튼에 맡긴다. */}
      {isFetchNextPageError && <LoadErrorState title={LOAD_ERROR_TITLE} onRetry={loadNextPage} />}
      {/* 끝이 계속 보이면 신호가 다시 오지 않아, 글이 늘거나 다시 읽는 상태가 바뀌면 새로 지켜본다. */}
      {hasNextPage && !isFetchNextPageError && (
        <Observer key={`${posts.length}-${isRefetching}`} onEnter={loadNextPage} />
      )}
    </>
  );
}

function OrganizationWithoutPosts() {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia>
          <FileText aria-hidden className="text-muted-foreground size-12" />
        </EmptyMedia>
        <EmptyTitle>{EMPTY_TITLE}</EmptyTitle>
        <EmptyDescription>{EMPTY_DESCRIPTION}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}
