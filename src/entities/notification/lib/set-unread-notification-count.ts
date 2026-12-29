import type { QueryClient } from '@tanstack/react-query';

import { getMyUnreadNotificationCountQueryKey } from '@/entities/notification/api/use-get-my-unread-notification-count';
import type { ApiResponseNotificationUnreadCountResponse } from '@/shared/api/generated';
import { refetchWithNewRequest } from '@/shared/api/refetch-with-new-request';

export const setUnreadNotificationCount = (queryClient: QueryClient, unreadCount: number) => {
  const queryKey = getMyUnreadNotificationCountQueryKey();
  const response = queryClient.getQueryData<ApiResponseNotificationUnreadCountResponse>(queryKey);

  // 조회하는 중에 넣으면 늦게 끝난 조회가 옛 값으로 덮는다.
  if (!response || queryClient.isFetching({ queryKey }) > 0) {
    void refetchWithNewRequest(queryClient, queryKey);
    return;
  }

  queryClient.setQueryData(queryKey, { ...response, data: { unreadCount } });
};
