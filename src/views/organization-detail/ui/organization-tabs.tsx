'use client';

import { useRouter, useSearchParams } from 'next/navigation';

import { getOrganizationPath } from '@/shared/config/navigation';
import { Tabs, TabsContent } from '@/shared/ui/tabs';
import { OrganizationMemberList } from '@/views/organization-detail/ui/organization-member-list';
import { OrganizationPostList } from '@/views/organization-detail/ui/organization-post-list';
import { OrganizationSeriesList } from '@/views/organization-detail/ui/organization-series-list';
import { OwnerTabList } from '@/widgets/owner-page';

const TAB_LIST_LABEL = '조직 화면';
const POSTS_TAB = { value: 'posts', label: '글' };
const SERIES_TAB = { value: 'series', label: '시리즈' };
const MEMBERS_TAB = { value: 'members', label: '멤버' };
const VISIBLE_TABS = [POSTS_TAB, SERIES_TAB, MEMBERS_TAB];

type Props = {
  organizationId: string;
  isOrganizationPending?: boolean;
};

export function OrganizationTabs({ organizationId, isOrganizationPending }: Props) {
  const router = useRouter();
  const requestedTabValue = useSearchParams().get('tab');
  const selectedTab = VISIBLE_TABS.find((tab) => tab.value === requestedTabValue) ?? POSTS_TAB;

  const moveToTab = (tabValue: string) => {
    const organizationPath = getOrganizationPath(organizationId);
    const tabPath = tabValue === POSTS_TAB.value ? organizationPath : `${organizationPath}?tab=${tabValue}`;
    router.push(tabPath, { scroll: false });
  };

  return (
    <Tabs hidden={isOrganizationPending} value={selectedTab.value} onValueChange={moveToTab}>
      <OwnerTabList label={TAB_LIST_LABEL} tabs={VISIBLE_TABS} />
      <TabsContent value={POSTS_TAB.value}>
        <OrganizationPostList organizationId={organizationId} isOrganizationPending={isOrganizationPending} />
      </TabsContent>
      <TabsContent value={SERIES_TAB.value}>
        <div className="p-4">
          <OrganizationSeriesList organizationId={organizationId} />
        </div>
      </TabsContent>
      <TabsContent value={MEMBERS_TAB.value}>
        <div className="p-4">
          <OrganizationMemberList organizationId={organizationId} />
        </div>
      </TabsContent>
    </Tabs>
  );
}
