'use client';

import { useRouter } from 'next/navigation';

import {
  useGetMyNotifications,
  useGetMyUnreadNotificationCount,
  useMarkNotificationsRead,
} from '@/entities/notification';
import type { NotificationListItemResponse } from '@/shared/api/generated';
import { Button } from '@/shared/ui/button';
import { Empty, EmptyDescription } from '@/shared/ui/empty';
import { LoadErrorState } from '@/shared/ui/load-error-state';
import { PageColumn } from '@/shared/ui/page-column';
import { getNotificationDestination } from '@/views/activity/lib/get-notification-destination';
import { NotificationListItem } from '@/views/activity/ui/notification-list-item';

export function ActivityView() {
  const router = useRouter();

  const { data: notifications = [], isLoadingError, isPending, refetch } = useGetMyNotifications();
  const { data: unreadCount = 0 } = useGetMyUnreadNotificationCount();
  const { isPending: isMarkingRead, mutate: markNotificationsRead } = useMarkNotificationsRead();

  const handleNotificationClick = (notification: NotificationListItemResponse) => {
    const destination = getNotificationDestination(notification);
    if (!destination) return;

    if (!notification.isRead) {
      markNotificationsRead({ data: { notificationIds: [notification.id] } });
    }

    router.push(destination);
  };

  const handleMarkAllAsRead = () => {
    const notificationIds = notifications
      .filter((notification) => !notification.isRead)
      .map((notification) => notification.id);

    if (notificationIds.length === 0) return;

    markNotificationsRead({ data: { notificationIds } });
  };

  return (
    <PageColumn>
      <div className="flex flex-col gap-2 pb-6">
        <div className="border-border flex items-center justify-between border-b pb-3">
          <h1 className="text-2xl font-bold">활동</h1>
          <Button variant="ghost" disabled={unreadCount === 0 || isMarkingRead} onClick={handleMarkAllAsRead}>
            모두 읽음
          </Button>
        </div>
        {isPending && (
          <Empty>
            <EmptyDescription>불러오는 중...</EmptyDescription>
          </Empty>
        )}
        {isLoadingError && <LoadErrorState title="알림을 불러오지 못했습니다." onRetry={refetch} />}
        {!isPending && !isLoadingError && notifications.length === 0 && (
          <Empty>
            <EmptyDescription>새 알림이 없습니다.</EmptyDescription>
          </Empty>
        )}
        <ul className="divide-border/60 divide-y">
          {notifications.map((notification) => (
            <li key={notification.id}>
              <NotificationListItem notification={notification} onClick={handleNotificationClick} />
            </li>
          ))}
        </ul>
      </div>
    </PageColumn>
  );
}
