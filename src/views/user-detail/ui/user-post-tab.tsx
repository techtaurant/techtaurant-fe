'use client';

import { FileText } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useId } from 'react';

import { CATEGORY_SEARCH_PARAM, findCategoryByPath, useSearchCategories } from '@/entities/category';
import { useGetUserPostList } from '@/entities/post-list';
import type { UserProfileResponse } from '@/shared/api/generated';
import { getProfilePath, HOME_PATH } from '@/shared/config/navigation';
import { cn } from '@/shared/lib/cn';
import { Badge } from '@/shared/ui/badge';
import { Observer } from '@/shared/ui/intersection-observer';
import { LoadErrorState } from '@/shared/ui/load-error-state';
import { UserTabEmpty } from '@/views/user-detail/ui/user-tab-empty';
import {
  CategoryWithoutPosts,
  OwnerPostRow,
  OwnerPostRowsSkeleton,
  OwnerPostsLayout,
  OwnerPostsSkeleton,
} from '@/widgets/owner-page';

const PERSONAL_SECTION_LABEL = '개인 블로그 글';
const ORGANIZATION_SECTION_TITLE = '조직으로 발행한 글';
const LOAD_ERROR_TITLE = '블로그 글을 불러오지 못했어요.';
const EMPTY_TITLE = '아직 블로그 글이 없어요';
const EMPTY_DESCRIPTION = '발행한 블로그 글은 태그 방마다 올라가고 여기에 모여요.';
const EMPTY_ACTION_LABEL = '홈 피드 보기';

type Props = {
  profile: UserProfileResponse;
  isPostCountFromBlock?: boolean;
};

export function UserPostTab({ profile, isPostCountFromBlock = false }: Props) {
  const { id: userId, personalPostCount, organizationPostCount } = profile;
  const organizationSectionTitleId = useId();

  const hasPersonalPosts = personalPostCount > 0;
  const path = useSearchParams().get(CATEGORY_SEARCH_PARAM) ?? '';
  const categories = useSearchCategories({ userId, path: '', enabled: hasPersonalPosts });
  const selected = path && hasPersonalPosts && categories.data ? findCategoryByPath(categories.data, path) : undefined;
  const personalPostList = useGetUserPostList({
    userId,
    params: { publishTarget: 'PERSONAL', categoryId: selected?.id },
    enabled: hasPersonalPosts && (!path || !!selected?.postCount),
  });
  // 개인 글을 다 읽기 전에 조직 글을 그리면, 개인 글이 붙을 때마다 읽던 자리가 아래로 밀린다.
  const isPersonalPostsEnd =
    !hasPersonalPosts ||
    (!!personalPostList.data && !personalPostList.isPlaceholderData && !personalPostList.hasNextPage);
  const isOrganizationSectionVisible = !path && organizationPostCount > 0 && isPersonalPostsEnd;
  const organizationPostList = useGetUserPostList({
    userId,
    params: { publishTarget: 'ORGANIZATION' },
    enabled: isOrganizationSectionVisible,
  });

  // 차단한 동안 읽은 글 수로는 글이 없다고 말할 수 없다.
  if (isPostCountFromBlock && !hasPersonalPosts && !organizationPostCount) return <OwnerPostRowsSkeleton />;
  if (path && hasPersonalPosts && !categories.isFetched) return <OwnerPostsSkeleton />;
  if (path && hasPersonalPosts && !categories.data) {
    return (
      <LoadErrorState
        title={LOAD_ERROR_TITLE}
        onRetry={() => categories.refetch()}
        retryDisabled={categories.isFetching}
      />
    );
  }
  if (!path && !hasPersonalPosts && organizationPostCount === 0) {
    return (
      <UserTabEmpty
        icon={FileText}
        title={EMPTY_TITLE}
        description={EMPTY_DESCRIPTION}
        actionLabel={EMPTY_ACTION_LABEL}
        actionHref={HOME_PATH}
      />
    );
  }

  const isEmptyCategory =
    path && (!selected?.postCount || (!personalPostList.isPlaceholderData && personalPostList.data?.length === 0));
  const sections = (
    <div className="flex flex-col gap-6">
      {hasPersonalPosts && (
        <section aria-label={PERSONAL_SECTION_LABEL}>
          <UserPostRows postList={personalPostList} />
        </section>
      )}
      {isOrganizationSectionVisible && (
        <section aria-labelledby={organizationSectionTitleId} className="flex flex-col gap-2">
          <h2 id={organizationSectionTitleId} className="flex items-center gap-2 px-4 pt-3 text-sm font-bold">
            {ORGANIZATION_SECTION_TITLE} <Badge variant="count">{organizationPostCount}</Badge>
          </h2>
          <UserPostRows postList={organizationPostList} />
        </section>
      )}
    </div>
  );

  return (
    <OwnerPostsLayout
      categories={hasPersonalPosts ? (categories.data ?? []) : []}
      totalPostCount={personalPostCount}
      selectedCategoryPath={path}
    >
      {isEmptyCategory ? (
        <CategoryWithoutPosts owner={{ label: `${profile.name} 블로그`, href: getProfilePath(userId) }} />
      ) : (
        sections
      )}
    </OwnerPostsLayout>
  );
}

type UserPostRowsProps = {
  postList: ReturnType<typeof useGetUserPostList>;
};

function UserPostRows({ postList }: UserPostRowsProps) {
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
  } = postList;

  const loadNextPage = () => {
    if (isFetching) return;
    fetchNextPage({ cancelRefetch: false });
  };

  // 재시도 때 이전 분류의 글이 임시로 돌아와도 버튼과 초점을 유지한다.
  if (isFetched && (!posts || isPlaceholderData)) {
    return <LoadErrorState title={LOAD_ERROR_TITLE} onRetry={() => refetch()} retryDisabled={isFetching} />;
  }
  if (!posts || (isPlaceholderData && !posts.length)) return <OwnerPostRowsSkeleton />;

  return (
    <div>
      <ul className={cn('flex flex-col transition-opacity', isPlaceholderData && 'opacity-50')}>
        {posts.map((post) => (
          <li key={post.id}>
            <OwnerPostRow post={post} />
          </li>
        ))}
      </ul>
      {/* 실패한 뒤에도 목록의 끝을 지켜보면 보이는 동안 계속 다시 부르므로, 다시 부르는 것은 버튼에 맡긴다. */}
      {isFetchNextPageError && <LoadErrorState title={LOAD_ERROR_TITLE} onRetry={loadNextPage} />}
      {/* 끝이 계속 보이면 신호가 다시 오지 않아, 글이 늘거나 다시 읽는 상태가 바뀌면 새로 지켜본다. */}
      {hasNextPage && !isPlaceholderData && !isFetchNextPageError && (
        <Observer key={`${posts.length}-${isRefetching}`} onEnter={loadNextPage} />
      )}
    </div>
  );
}
