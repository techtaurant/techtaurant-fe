'use client';

import { FileText } from 'lucide-react';
import { useId } from 'react';

import { useGetUserPostList } from '@/entities/post-list';
import type { UserProfileResponse } from '@/shared/api/generated';
import { HOME_PATH } from '@/shared/config/navigation';
import { Badge } from '@/shared/ui/badge';
import { Observer } from '@/shared/ui/intersection-observer';
import { LoadErrorState } from '@/shared/ui/load-error-state';
import { UserTabEmpty } from '@/views/user-detail/ui/user-tab-empty';
import { OwnerPostRow, OwnerPostRowsSkeleton } from '@/widgets/owner-page';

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
  const personalPostList = useGetUserPostList({
    userId,
    params: { publishTarget: 'PERSONAL' },
    enabled: hasPersonalPosts,
  });
  // 개인 글을 다 읽기 전에 조직 글을 그리면, 개인 글이 붙을 때마다 읽던 자리가 아래로 밀린다.
  const isPersonalPostsEnd = !hasPersonalPosts || (!!personalPostList.data && !personalPostList.hasNextPage);
  const isOrganizationSectionVisible = organizationPostCount > 0 && isPersonalPostsEnd;
  const organizationPostList = useGetUserPostList({
    userId,
    params: { publishTarget: 'ORGANIZATION' },
    enabled: isOrganizationSectionVisible,
  });

  if (!hasPersonalPosts && organizationPostCount === 0) {
    // 차단한 동안 읽은 글 수로는 글이 없다고 말할 수 없다.
    if (isPostCountFromBlock) return <OwnerPostRowsSkeleton />;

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

  return (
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
    refetch,
  } = postList;

  const loadNextPage = () => {
    if (isFetching) return;
    fetchNextPage({ cancelRefetch: false });
  };

  if (!isFetched) return <OwnerPostRowsSkeleton />;
  if (!posts) return <LoadErrorState title={LOAD_ERROR_TITLE} onRetry={() => refetch()} retryDisabled={isFetching} />;

  return (
    <div>
      <ul className="flex flex-col">
        {posts.map((post) => (
          <li key={post.id}>
            <OwnerPostRow post={post} />
          </li>
        ))}
      </ul>
      {/* 실패한 뒤에도 목록의 끝을 지켜보면 보이는 동안 계속 다시 부르므로, 다시 부르는 것은 버튼에 맡긴다. */}
      {isFetchNextPageError && <LoadErrorState title={LOAD_ERROR_TITLE} onRetry={loadNextPage} />}
      {/* 끝이 계속 보이면 신호가 다시 오지 않아, 글이 늘거나 다시 읽는 상태가 바뀌면 새로 지켜본다. */}
      {hasNextPage && !isFetchNextPageError && (
        <Observer key={`${posts.length}-${isRefetching}`} onEnter={loadNextPage} />
      )}
    </div>
  );
}
