'use client';

import { FileText } from 'lucide-react';

import { useGetOrganizationPostList } from '@/entities/post-list';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/shared/ui/empty';
import { Observer } from '@/shared/ui/intersection-observer';
import { LoadErrorState } from '@/shared/ui/load-error-state';
import { OwnerPostRow, OwnerPostsSkeleton } from '@/widgets/owner-page';

const LIST_LABEL = '조직 글';
const LOAD_ERROR_TITLE = '글을 불러오지 못했어요.';
const EMPTY_TITLE = '아직 발행한 글이 없어요';
const EMPTY_DESCRIPTION = '멤버가 조직으로 발행한 글이 여기에 모여요.';

type Props = {
  organizationId: string;
  isOrganizationPending?: boolean;
};

export function OrganizationPostList({ organizationId, isOrganizationPending }: Props) {
  const {
    data: posts,
    fetchNextPage,
    hasNextPage,
    isFetching,
    isFetchNextPageError,
    isFetched,
    isRefetching,
    refetch,
  } = useGetOrganizationPostList(organizationId);

  const loadNextPage = () => {
    if (isFetching) return;
    fetchNextPage({ cancelRefetch: false });
  };

  if (isOrganizationPending) return null;
  if (!isFetched) return <OwnerPostsSkeleton />;
  if (!posts) return <LoadErrorState title={LOAD_ERROR_TITLE} onRetry={() => refetch()} retryDisabled={isFetching} />;
  if (posts.length === 0) return <OrganizationWithoutPosts />;

  return (
    <>
      <ul aria-label={LIST_LABEL} className="flex flex-col">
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
