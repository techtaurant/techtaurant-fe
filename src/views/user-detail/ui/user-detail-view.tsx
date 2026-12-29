'use client';

import { ListTree } from 'lucide-react';
import { notFound } from 'next/navigation';
import { overlay } from 'overlay-kit';
import { useEffect, useRef } from 'react';

import { useSearchCategories } from '@/entities/category';
import { useGetUserProfileImage } from '@/entities/user';
import {
  PostCategoryFilterList,
  PostPeriodFilter,
  PostSortFilter,
  usePostListFilters,
} from '@/features/post-list-filter';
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
    isError: isProfileError,
    refetch: refetchProfile,
  } = useGetUserProfileImage({ userId });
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
  if (!isProfileError && !profile) notFound();
  if (!profile) return <LoadErrorState title={LOAD_ERROR_TITLE} onRetry={refetchProfile} />;

  return (
    <div className="mx-auto flex w-full max-w-350">
      <aside className="scrollbar-hidden border-border bg-sidebar rounded-l-card top-app-header sticky hidden h-[calc(100dvh-var(--app-header-height)-1rem)] w-70 shrink-0 self-start overflow-y-auto overscroll-contain border-r p-6 [overflow-anchor:none] lg:block">
        <PostCategoryFilterList categories={categories ?? []} categoryId={categoryId} onChange={setCategoryFilter} />
      </aside>
      <div className="min-w-0 flex-1 px-4 py-6 md:px-6">
        <UserProfileHeader userId={userId} profile={profile} />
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
