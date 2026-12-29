'use client';

import { ListTree } from 'lucide-react';
import { notFound } from 'next/navigation';
import { overlay } from 'overlay-kit';
import { useEffect, useRef } from 'react';

import { useSearchCategories } from '@/entities/category';
import { useGetUserProfile } from '@/entities/user';
import {
  PostCategoryFilterList,
  PostPeriodFilter,
  PostSortFilter,
  usePostListFilters,
} from '@/features/post-list-filter';
import { ApiError } from '@/shared/api/api-error';
import { Button } from '@/shared/ui/legacy-button';
import { LoadErrorState } from '@/shared/ui/load-error-state';
import { UserCategorySidebar } from '@/views/user-detail/ui/user-category-sidebar';
import { UserPostList } from '@/views/user-detail/ui/user-post-list';
import { UserProfileHeader } from '@/views/user-detail/ui/user-profile-header';

const LOAD_ERROR_TITLE = '프로필을 불러오지 못했어요.';

type Props = {
  userId: string;
};

export function UserDetailView({ userId }: Props) {
  const { filters, setCategoryFilter } = usePostListFilters();
  const {
    data: profile,
    isPending: isProfilePending,
    error: profileError,
    refetch: refetchProfile,
  } = useGetUserProfile(userId);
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

  if (isProfilePending) return null;
  // 로그인이 만료돼 서버가 읽지 못한 프로필은 브라우저가 다시 읽으므로, 없는 사용자인 것도 여기서 처음 안다.
  if (!profile && profileError instanceof ApiError && profileError.httpStatus === 404) notFound();
  if (!profile) return <LoadErrorState title={LOAD_ERROR_TITLE} onRetry={refetchProfile} />;

  return (
    <div className="mx-auto flex w-full max-w-350">
      <aside className="scrollbar-hidden border-border bg-sidebar rounded-l-card top-app-header sticky hidden h-[calc(100dvh-var(--app-header-height)-1rem)] w-70 shrink-0 self-start overflow-y-auto overscroll-contain border-r p-6 [overflow-anchor:none] lg:block">
        <PostCategoryFilterList categories={categories ?? []} categoryId={categoryId} onChange={setCategoryFilter} />
      </aside>
      <div className="min-w-0 flex-1 px-4 py-6 md:px-6">
        <UserProfileHeader profile={profile} />
        <Button
          variant="outline"
          size="lg"
          onClick={openCategorySidebar}
          className="text-foreground mb-4 rounded-full text-sm font-bold lg:hidden"
        >
          <ListTree className="size-4" aria-hidden />
          카테고리 보기
        </Button>
        <div className="border-border mb-4 flex flex-col gap-3 border-b py-3 md:flex-row md:items-center md:justify-between">
          <PostPeriodFilter />
          <PostSortFilter />
        </div>
        <UserPostList userId={userId} categoryId={categoryId} />
      </div>
    </div>
  );
}
