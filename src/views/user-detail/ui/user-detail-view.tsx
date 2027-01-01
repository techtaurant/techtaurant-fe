'use client';

import { HydrationBoundary, type HydrationBoundaryProps } from '@tanstack/react-query';
import { ListTree } from 'lucide-react';
import { notFound } from 'next/navigation';
import { overlay } from 'overlay-kit';
import { useEffect, useRef, useState } from 'react';

import { useSearchCategories } from '@/entities/category';
import { useGetUserProfile } from '@/entities/user';
import { PostCategoryFilterList, usePostListFilters } from '@/features/post-list-filter';
import { ApiError } from '@/shared/api/api-error';
import { Button } from '@/shared/ui/legacy-button';
import { LoadErrorState } from '@/shared/ui/load-error-state';
import { UserBlockedNotice } from '@/views/user-detail/ui/user-blocked-notice';
import { UserCategorySidebar } from '@/views/user-detail/ui/user-category-sidebar';
import { UserProfileHeader } from '@/views/user-detail/ui/user-profile-header';
import { UserProfileHeaderSkeleton } from '@/views/user-detail/ui/user-profile-header-skeleton';
import { UserProfileTabs, UserProfileTabsSkeleton } from '@/views/user-detail/ui/user-profile-tabs';
import { useOrganizationViewer } from '@/widgets/app-shell';

const LOAD_ERROR_TITLE = '프로필을 불러오지 못했어요.';

type Props = {
  userId: string;
};

export function UserDetailView({ userId }: Props) {
  const { filters, setCategoryFilter } = usePostListFilters();
  const {
    data: profile,
    isPending: isProfilePending,
    isFetching: isProfileFetching,
    error: profileError,
    refetch: refetchProfile,
  } = useGetUserProfile(userId);
  // 다시 읽기 시작하면 조회의 error가 비워진다. 누른 "다시 시도"가 사라져 포커스를 잃지 않게 마지막 실패를 계속 보인다.
  const [lastProfileError, setLastProfileError] = useState(profileError);
  if (profileError && profileError !== lastProfileError) setLastProfileError(profileError);

  const isBanned = profile?.isBanned ?? false;
  // 서버는 차단한 사람의 글을 글 수에서 뺀다. 차단을 풀어도 프로필을 다시 읽기 전까지는 차단한 동안의 글 수가 남는다.
  const [isPostCountFromBlock, setIsPostCountFromBlock] = useState(false);
  const isPostCountStillFromBlock = isBanned || (isPostCountFromBlock && isProfileFetching);
  if (isPostCountStillFromBlock !== isPostCountFromBlock) setIsPostCountFromBlock(isPostCountStillFromBlock);

  const { data: categories } = useSearchCategories({ userId, path: '' });
  const categoryId = filters.categoryId;
  const sidebarIdRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (sidebarIdRef.current === null) return;

      overlay.unmount(sidebarIdRef.current);
      sidebarIdRef.current = null;
    };
  }, [userId]);

  const openCategorySidebar = () => {
    sidebarIdRef.current = overlay.open(({ isOpen, unmount }) => (
      <UserCategorySidebar
        isOpen={isOpen}
        onClose={unmount}
        userId={userId}
        categoryId={categoryId}
        onChange={setCategoryFilter}
      />
    ));
  };

  if (!profile && (lastProfileError || !isProfilePending)) {
    // 로그인이 만료돼 서버가 읽지 못한 프로필은 브라우저가 다시 읽으므로, 없는 사용자인 것도 여기서 처음 안다.
    if (lastProfileError instanceof ApiError && lastProfileError.httpStatus === 404) notFound();

    return <LoadErrorState title={LOAD_ERROR_TITLE} onRetry={refetchProfile} />;
  }

  return (
    <div className="mx-auto flex w-full max-w-350">
      {!isBanned && (
        <aside className="scrollbar-hidden border-border bg-sidebar rounded-l-card top-app-header sticky hidden h-[calc(100dvh-var(--app-header-height)-1rem)] w-70 shrink-0 self-start overflow-y-auto overscroll-contain border-r p-6 [overflow-anchor:none] lg:block">
          <PostCategoryFilterList categories={categories ?? []} categoryId={categoryId} onChange={setCategoryFilter} />
        </aside>
      )}
      <div className="min-w-0 flex-1">
        {profile ? <UserProfileHeader profile={profile} /> : <UserProfileHeaderSkeleton />}
        {isBanned ? (
          <UserBlockedNotice />
        ) : profile ? (
          <UserProfileTabs profile={profile} isPostCountFromBlock={isPostCountFromBlock} categoryId={categoryId}>
            <Button
              variant="outline"
              size="lg"
              onClick={openCategorySidebar}
              className="text-foreground mb-4 rounded-full text-sm font-bold lg:hidden"
            >
              <ListTree className="size-4" aria-hidden />
              카테고리 보기
            </Button>
          </UserProfileTabs>
        ) : (
          <UserProfileTabsSkeleton />
        )}
      </div>
    </div>
  );
}

type BoundaryProps = HydrationBoundaryProps & { serverViewerId?: string | null };

export function UserHydrationBoundary({ state, serverViewerId, children }: BoundaryProps) {
  const { viewerId, isChangingViewer } = useOrganizationViewer(serverViewerId);
  if (isChangingViewer) return <UserProfileHeaderSkeleton />;

  // 다른 계정으로 돌아오면 서버가 미리 보낸 내 비공개 글을 다시 넣지 않는다.
  const canHydrate = viewerId === undefined || viewerId === serverViewerId;
  return <HydrationBoundary state={canHydrate ? state : undefined}>{children}</HydrationBoundary>;
}
