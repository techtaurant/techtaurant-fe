'use client';

import {
  useGetMyNotifications,
  useGetMyUnreadNotificationCount,
  useMarkNotificationsRead,
} from '@/entities/notification';
import { Button } from '@/shared/ui/button';
import { Empty, EmptyDescription } from '@/shared/ui/empty';
import { ItemGroup } from '@/shared/ui/item';
import { LoadErrorState } from '@/shared/ui/load-error-state';
import { PageColumn } from '@/shared/ui/page-column';
import { ActivityRow } from '@/views/activity/ui/activity-row';

const LIST_LABEL = '전체 알림';

export function ActivityView() {
  const { data: notifications = [], isLoadingError, isPending, refetch } = useGetMyNotifications();
  const { data: unreadCount = 0 } = useGetMyUnreadNotificationCount();
  const { isPending: isMarkingRead, mutate: markNotificationsRead } = useMarkNotificationsRead();

  const markRead = (id: string) => markNotificationsRead({ data: { notificationIds: [id] } });

  const handleMarkAllAsRead = () => {
    const notificationIds = notifications
      .filter((notification) => !notification.isRead)
      .map((notification) => notification.id);

    if (notificationIds.length === 0) return;

    markNotificationsRead({ data: { notificationIds } });
  };

  return (
    <PageColumn>
      <div className="flex flex-col gap-6 pb-6">
        <div className="flex items-center justify-between">
          <h1 className="text-3xl">활동</h1>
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
        {!isPending && !isLoadingError && !notifications.some(({ actor }) => actor) && (
          <Empty>
            <EmptyDescription>새 알림이 없습니다.</EmptyDescription>
          </Empty>
        )}
        <ItemGroup aria-label={LIST_LABEL}>
          {notifications.map((notification) => (
            <ActivityRow key={notification.id} notification={notification} onRead={markRead} />
          ))}
        </ItemGroup>
      </div>
    </PageColumn>
  );
}
