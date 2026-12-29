import type { QueryClient } from '@tanstack/react-query';

import {
  getMyNotificationsQueryKey,
  getMyUnreadNotificationCountQueryKey,
  setUnreadNotificationCount,
} from '@/entities/notification';
import type { NotificationUnreadCountResponse } from '@/shared/api/generated';
import { refetchWithNewRequest } from '@/shared/api/refetch-with-new-request';

const isUnreadCountResponse = (data: unknown): data is NotificationUnreadCountResponse => {
  return typeof data === 'object' && data !== null && 'unreadCount' in data && typeof data.unreadCount === 'number';
};

export const applyRealtimeEvent = (queryClient: QueryClient, eventName: string, data: unknown) => {
  if (eventName !== 'connected' && eventName !== 'notification-unread-count-changed') return;

  if (eventName === 'notification-unread-count-changed' && isUnreadCountResponse(data)) {
    setUnreadNotificationCount(queryClient, data.unreadCount);
  } else {
    void refetchWithNewRequest(queryClient, getMyUnreadNotificationCountQueryKey());
  }

  void refetchWithNewRequest(queryClient, getMyNotificationsQueryKey());
};
