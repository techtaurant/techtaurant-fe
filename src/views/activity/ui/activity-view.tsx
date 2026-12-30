'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';

import {
  useGetMyUnreadNotificationCount,
  useGetNotificationList,
  useMarkNotificationsRead,
} from '@/entities/notification';
import { useGetMe } from '@/entities/user';
import { LoginPrompt } from '@/features/auth';
import { ApiError } from '@/shared/api/api-error';
import { Button } from '@/shared/ui/button';
import { PageColumn } from '@/shared/ui/page-column';
import { ACTIVITY_TAB_SEARCH_PARAM, type ActivityTab, parseActivityTab } from '@/views/activity/config/activity-tabs';
import { ActivityList, ActivityListError } from '@/views/activity/ui/activity-list';
import { ActivityListSkeleton } from '@/views/activity/ui/activity-list-skeleton';
import { ActivityTabChips } from '@/views/activity/ui/activity-tab-chips';

export function ActivityView() {
  const { data: me, error, isPending, refetch } = useGetMe();
  if (isPending) return <ActivityListSkeleton />;
  if (error instanceof ApiError && error.httpStatus === 401) return <LoginPrompt />;
  if (!me) {
    return <ActivityListError onRetry={() => refetch()} />;
  }

  return <AccountActivity key={me.id} viewerId={me.id} />;
}

function AccountActivity({ viewerId }: { viewerId: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const selectedTab = parseActivityTab(searchParams.get(ACTIVITY_TAB_SEARCH_PARAM));
  const list = useGetNotificationList(viewerId, selectedTab.category);
  const { data: unreadCount = 0 } = useGetMyUnreadNotificationCount();
  const { isPending: isMarkingRead, mutate: markNotificationsRead } = useMarkNotificationsRead();

  const moveToTab = (tab: ActivityTab) => {
    const params = new URLSearchParams(searchParams.toString());
    if (tab.value === 'all') params.delete(ACTIVITY_TAB_SEARCH_PARAM);
    else params.set(ACTIVITY_TAB_SEARCH_PARAM, tab.value);
    const query = params.toString();
    router.push(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };

  const markRead = (id: string) => markNotificationsRead({ data: { notificationIds: [id] } });

  const handleMarkAllAsRead = () => {
    const notificationIds = (list.data ?? [])
      .filter((notification) => !notification.isRead)
      .map((notification) => notification.id);

    if (notificationIds.length === 0) return;

    markNotificationsRead({ data: { notificationIds } });
  };

  if (list.error?.httpStatus === 401) return <LoginPrompt />;
  const isMarkAllDisabled = unreadCount === 0 || isMarkingRead || !list.data || list.isPlaceholderData;

  return (
    <PageColumn>
      <div className="flex flex-col gap-6 pb-6">
        <div className="flex items-center justify-between">
          <h1 className="text-3xl">활동</h1>
          <Button variant="ghost" disabled={isMarkAllDisabled} onClick={handleMarkAllAsRead}>
            모두 읽음
          </Button>
        </div>
        <div className="flex flex-col gap-4">
          <ActivityTabChips selectedTab={selectedTab} onSelectTab={moveToTab} />
          <ActivityList tab={selectedTab} list={list} onRead={markRead} />
        </div>
      </div>
    </PageColumn>
  );
}
