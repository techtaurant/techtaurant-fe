import { useEffect, useState } from 'react';

import { useGetMyUnreadNotificationCount, useMarkAllNotificationsRead } from '@/entities/notification';
import type { NotificationListItemResponse } from '@/shared/api/generated';

type Params = { hasUnreadRow: boolean; isListFresh: boolean };

export const useReadNotificationsOnOpen = ({ hasUnreadRow, isListFresh }: Params) => {
  const [firstReadAt, setFirstReadAt] = useState<string>();
  const { data: unreadCount = 0 } = useGetMyUnreadNotificationCount();
  const { mutate: markAllNotificationsRead } = useMarkAllNotificationsRead({
    onSuccess: (readAt) => setFirstReadAt((previous) => previous ?? readAt),
  });
  const hasNotificationToRead = isListFresh && (unreadCount > 0 || hasUnreadRow);

  useEffect(() => {
    if (hasNotificationToRead) markAllNotificationsRead();
  }, [hasNotificationToRead, markAllNotificationsRead]);

  const isNewNotification = ({ readAt }: NotificationListItemResponse) =>
    !readAt || (firstReadAt !== undefined && Date.parse(readAt) >= Date.parse(firstReadAt));

  return { isNewNotification };
};
