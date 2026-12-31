import { type InfiniteData, useQueryClient } from '@tanstack/react-query';

import { getMyUnreadNotificationCountQueryKey } from '@/entities/notification/api/use-get-my-unread-notification-count';
import { getNotificationListQueryKey } from '@/entities/notification/api/use-get-notification-list';
import { setUnreadNotificationCount } from '@/entities/notification/lib/set-unread-notification-count';
import {
  type ApiResponseCursorPageResponseNotificationListItemResponse as NotificationPage,
  useMarkAllNotificationsReadApi,
} from '@/shared/api/generated';

const markPageRead = (page: NotificationPage, readAt: string) => {
  if (!page.data) return page;
  const content = page.data.content.map((row) => (row.readAt ? row : { ...row, readAt, isRead: true }));
  return { ...page, data: { ...page.data, content } };
};

export const useMarkAllNotificationsRead = ({ onSuccess }: { onSuccess: (readAt: string) => void }) => {
  const queryClient = useQueryClient();

  return useMarkAllNotificationsReadApi({
    mutation: {
      onSuccess: async ({ data }) => {
        if (!data) return;
        onSuccess(data.readAt);
        queryClient.setQueriesData<InfiniteData<NotificationPage>>(
          { queryKey: getNotificationListQueryKey() },
          (list) => list && { ...list, pages: list.pages.map((page) => markPageRead(page, data.readAt)) },
        );

        const queryKey = getMyUnreadNotificationCountQueryKey();
        await queryClient.cancelQueries({ queryKey });
        setUnreadNotificationCount(queryClient, 0);
        if (queryClient.getQueryData(queryKey)) await queryClient.invalidateQueries({ queryKey });
      },
    },
  });
};
