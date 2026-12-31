import { useEffect, useRef, useState } from 'react';

import { useGetMyUnreadNotificationCount, useMarkAllNotificationsRead } from '@/entities/notification';
import type { NotificationListItemResponse } from '@/shared/api/generated';

type Params = { hasUnreadRow: boolean; isListFresh: boolean };

export const useReadNotificationsOnOpen = ({ hasUnreadRow, isListFresh }: Params) => {
  const [firstReadAt, setFirstReadAt] = useState<string>();
  const sawZeroAfterFailure = useRef(false);
  const { data: unreadCount } = useGetMyUnreadNotificationCount();
  const {
    mutate: markAllNotificationsRead,
    isPending,
    isError,
  } = useMarkAllNotificationsRead({
    onSuccess: (readAt) => setFirstReadAt((previous) => previous ?? readAt),
  });

  const hasUnreadCount = unreadCount !== undefined && unreadCount > 0;
  const hasNotificationToRead = isListFresh && (hasUnreadCount || (!isError && hasUnreadRow));
  const isZeroAfterFailure = isError && unreadCount === 0;

  useEffect(() => {
    if (isPending) return;
    if (isZeroAfterFailure) sawZeroAfterFailure.current = true;
    if (!hasNotificationToRead || (isError && !sawZeroAfterFailure.current)) return;

    sawZeroAfterFailure.current = false;
    markAllNotificationsRead();
  }, [hasNotificationToRead, isZeroAfterFailure, isPending, isError, markAllNotificationsRead]);

  const isNewNotification = ({ readAt }: NotificationListItemResponse) =>
    !readAt || (firstReadAt !== undefined && Date.parse(readAt) >= Date.parse(firstReadAt));

  return { isNewNotification };
};
