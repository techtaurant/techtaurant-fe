'use client';

import { useRouter, useSearchParams } from 'next/navigation';

import { OrganizationMemberInvite } from '@/features/organization-invite';
import { OrganizationJoinRequestList } from '@/features/organization-join-request';
import type { OrganizationResponse } from '@/shared/api/generated';
import { getOrganizationPath } from '@/shared/config/navigation';
import { Tabs, TabsContent } from '@/shared/ui/tabs';
import { OrganizationMemberList } from '@/views/organization-detail/ui/organization-member-list';
import { OrganizationPostList } from '@/views/organization-detail/ui/organization-post-list';
import { OrganizationSeriesList } from '@/views/organization-detail/ui/organization-series-list';
import { OwnerTabList, OwnerTabListSkeleton } from '@/widgets/owner-page';

const TAB_LIST_LABEL = '조직 화면';
const POSTS_TAB = { value: 'posts', label: '글' };
const SERIES_TAB = { value: 'series', label: '시리즈' };
const MEMBERS_TAB = { value: 'members', label: '멤버' };
const REQUESTS_TAB = { value: 'requests', label: '가입 요청' };
const PUBLIC_TABS = [POSTS_TAB, SERIES_TAB, MEMBERS_TAB];
const ADMIN_TABS = [...PUBLIC_TABS, REQUESTS_TAB];

type Props = {
  organizationId: string;
  isOrganizationPending?: boolean;
  isCheckingAdmin?: boolean;
  adminOrganization?: OrganizationResponse;
};

export function OrganizationTabs({ organizationId, isOrganizationPending, isCheckingAdmin, adminOrganization }: Props) {
  const router = useRouter();
  const requestedTabValue = useSearchParams().get('tab');
  if (requestedTabValue === REQUESTS_TAB.value) {
    if (isOrganizationPending) return null;
    if (isCheckingAdmin) return <OwnerTabListSkeleton />;
  }
  const tabs = adminOrganization ? ADMIN_TABS : PUBLIC_TABS;
  const selectedTab = tabs.find((tab) => tab.value === requestedTabValue) ?? POSTS_TAB;

  const moveToTab = (tabValue: string) => {
    const organizationPath = getOrganizationPath(organizationId);
    const tabPath = tabValue === POSTS_TAB.value ? organizationPath : `${organizationPath}?tab=${tabValue}`;
    router.push(tabPath, { scroll: false });
  };

  return (
    <Tabs hidden={isOrganizationPending} value={selectedTab.value} onValueChange={moveToTab}>
      <OwnerTabList label={TAB_LIST_LABEL} tabs={tabs} />
      <TabsContent value={POSTS_TAB.value}>
        <OrganizationPostList organizationId={organizationId} isOrganizationPending={isOrganizationPending} />
      </TabsContent>
      <TabsContent value={SERIES_TAB.value}>
        <div className="p-4">
          <OrganizationSeriesList organizationId={organizationId} />
        </div>
      </TabsContent>
      <TabsContent value={MEMBERS_TAB.value}>
        <div className="flex flex-col gap-6 p-4">
          {adminOrganization && <OrganizationMemberInvite organization={adminOrganization} />}
          <OrganizationMemberList organizationId={organizationId} isAdmin={!!adminOrganization} />
        </div>
      </TabsContent>
      {adminOrganization && (
        <TabsContent value={REQUESTS_TAB.value}>
          <div className="p-4">
            <OrganizationJoinRequestList organization={adminOrganization} />
          </div>
        </TabsContent>
      )}
    </Tabs>
  );
}
