import type { QueryClient } from '@tanstack/react-query';

import {
  getMyUnreadNotificationCountQueryKey,
  getNotificationListQueryKey,
  setUnreadNotificationCount,
} from '@/entities/notification';
import { getMyRoomsQueryKey, setRoomUnreadCount } from '@/entities/room';
import type { NotificationUnreadCountResponse, RoomUnreadCountPayload } from '@/shared/api/generated';
import { refetchWithNewRequest } from '@/shared/api/refetch-with-new-request';

const isUnreadCountResponse = (data: unknown): data is NotificationUnreadCountResponse => {
  return typeof data === 'object' && data !== null && 'unreadCount' in data && typeof data.unreadCount === 'number';
};

const isRoomUnreadCountPayload = (data: unknown): data is RoomUnreadCountPayload => {
  return isUnreadCountResponse(data) && 'roomId' in data && typeof data.roomId === 'string';
};

export const applyRealtimeEvent = (queryClient: QueryClient, eventName: string, data: unknown) => {
  if (eventName === 'room-unread-count-changed' && isRoomUnreadCountPayload(data)) {
    setRoomUnreadCount(queryClient, data.roomId, data.unreadCount);
    return;
  }

  if (eventName !== 'connected' && eventName !== 'notification-unread-count-changed') return;

  if (eventName === 'connected') {
    void refetchWithNewRequest(queryClient, getMyRoomsQueryKey());
  }

  if (eventName === 'notification-unread-count-changed' && isUnreadCountResponse(data)) {
    setUnreadNotificationCount(queryClient, data.unreadCount);
  } else {
    void refetchWithNewRequest(queryClient, getMyUnreadNotificationCountQueryKey());
  }

  void refetchWithNewRequest(queryClient, getNotificationListQueryKey());
};
