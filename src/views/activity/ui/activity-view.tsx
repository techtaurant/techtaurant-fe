'use client';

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
import { ActivityList, ActivityListError } from '@/views/activity/ui/activity-list';
import { ActivityListSkeleton } from '@/views/activity/ui/activity-list-skeleton';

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
  const list = useGetNotificationList(viewerId);
  const { data: unreadCount = 0 } = useGetMyUnreadNotificationCount();
  const { isPending: isMarkingRead, mutate: markNotificationsRead } = useMarkNotificationsRead();

  const markRead = (id: string) => markNotificationsRead({ data: { notificationIds: [id] } });

  const handleMarkAllAsRead = () => {
    const notificationIds = (list.data ?? [])
      .filter((notification) => !notification.isRead)
      .map((notification) => notification.id);

    if (notificationIds.length === 0) return;

    markNotificationsRead({ data: { notificationIds } });
  };

  if (list.error?.httpStatus === 401) return <LoginPrompt />;
  const isMarkAllDisabled = unreadCount === 0 || isMarkingRead || !list.data;

  return (
    <PageColumn>
      <div className="flex flex-col gap-6 pb-6">
        <div className="flex items-center justify-between">
          <h1 className="text-3xl">활동</h1>
          <Button variant="ghost" disabled={isMarkAllDisabled} onClick={handleMarkAllAsRead}>
            모두 읽음
          </Button>
        </div>
        <ActivityList list={list} onRead={markRead} />
      </div>
    </PageColumn>
  );
}
