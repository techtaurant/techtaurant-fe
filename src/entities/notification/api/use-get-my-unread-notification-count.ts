import { getGetMyUnreadNotificationCountApiQueryKey, useGetMyUnreadNotificationCountApi } from '@/shared/api/generated';

type Params = {
  enabled?: boolean;
};

export const getMyUnreadNotificationCountQueryKey = () => {
  return getGetMyUnreadNotificationCountApiQueryKey();
};

export const useGetMyUnreadNotificationCount = ({ enabled = true }: Params = {}) => {
  return useGetMyUnreadNotificationCountApi({
    query: {
      enabled,
      select: (response) => response.data?.unreadCount ?? 0,
    },
  });
};
