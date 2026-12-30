'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import type { ReactNode } from 'react';

import type { UserProfileResponse } from '@/shared/api/generated';
import { getProfileTabPath } from '@/shared/config/navigation';
import { Tabs, TabsContent } from '@/shared/ui/tabs';
import {
  getSelectedUserProfileTab,
  USER_PROFILE_POSTS_TAB,
  USER_PROFILE_TABS,
} from '@/views/user-detail/model/user-profile-tabs';
import { UserPostList } from '@/views/user-detail/ui/user-post-list';
import { UserPostTab } from '@/views/user-detail/ui/user-post-tab';
import { OwnerPostsSkeleton, OwnerTabList, OwnerTabListSkeleton } from '@/widgets/owner-page';

const TAB_LIST_LABEL = '프로필 글 종류';

type Props = {
  profile: UserProfileResponse;
  isPostCountFromBlock: boolean;
  categoryId?: string;
  categoryButton: ReactNode;
};

export function UserProfileTabs({ profile, isPostCountFromBlock, categoryId, categoryButton }: Props) {
  const router = useRouter();
  const selectedTab = getSelectedUserProfileTab(useSearchParams().get('tab'));

  const moveToTab = (tabValue: string) => {
    router.push(getProfileTabPath(profile.id, tabValue), { scroll: false });
  };

  return (
    <Tabs value={selectedTab.value} onValueChange={moveToTab}>
      <OwnerTabList label={TAB_LIST_LABEL} tabs={USER_PROFILE_TABS} />
      <TabsContent value={USER_PROFILE_POSTS_TAB.value}>
        <div className="px-4 pt-2 md:px-6 lg:hidden">{categoryButton}</div>
        {categoryId ? (
          <div className="px-4 pb-6 md:px-6">
            <UserPostList userId={profile.id} categoryId={categoryId} />
          </div>
        ) : (
          <UserPostTab profile={profile} isPostCountFromBlock={isPostCountFromBlock} />
        )}
      </TabsContent>
    </Tabs>
  );
}

export function UserProfileTabsSkeleton() {
  return (
    <div data-testid="profile-tabs-skeleton" className="flex flex-col gap-2">
      <OwnerTabListSkeleton />
      <OwnerPostsSkeleton />
    </div>
  );
}
