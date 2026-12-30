import { useQueryClient } from '@tanstack/react-query';

import { getMyUnreadNotificationCountQueryKey } from '@/entities/notification/api/use-get-my-unread-notification-count';
import { getNotificationListQueryKey } from '@/entities/notification/api/use-get-notification-list';
import { useMarkNotificationsReadApi } from '@/shared/api/generated';
import { toast } from '@/shared/ui/toast';

export const useMarkNotificationsRead = () => {
  const queryClient = useQueryClient();

  return useMarkNotificationsReadApi({
    mutation: {
      onSuccess: () => {
        return Promise.all([
          queryClient.invalidateQueries({ queryKey: getNotificationListQueryKey() }),
          queryClient.invalidateQueries({ queryKey: getMyUnreadNotificationCountQueryKey() }),
        ]);
      },
      onError: () => {
        toast.error('알림을 읽음 처리하지 못했습니다.');
      },
    },
  });
};
