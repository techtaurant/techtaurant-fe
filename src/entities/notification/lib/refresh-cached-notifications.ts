import type { QueryClient } from '@tanstack/react-query';

import { getMyUnreadNotificationCountQueryKey } from '@/entities/notification/api/use-get-my-unread-notification-count';
import { getNotificationListQueryKey } from '@/entities/notification/api/use-get-notification-list';
import { refetchWithNewRequest } from '@/shared/api/refetch-with-new-request';

export const refreshCachedNotifications = (queryClient: QueryClient) => {
  // 차단하거나 글 공개 범위가 바뀌면 다시 읽는 동안에도 이전 본문을 보여 주지 않는다.
  void queryClient.resetQueries({ queryKey: getNotificationListQueryKey() });
  void refetchWithNewRequest(queryClient, getMyUnreadNotificationCountQueryKey());
};
