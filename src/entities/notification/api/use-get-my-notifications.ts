import { getGetMyNotificationsApiQueryKey, useGetMyNotificationsApi } from '@/shared/api/generated';

const NOTIFICATION_LIST_SIZE = 20;

const notificationListParams = { size: NOTIFICATION_LIST_SIZE };

export const getMyNotificationsQueryKey = () => {
  return getGetMyNotificationsApiQueryKey();
};

export const useGetMyNotifications = () => {
  return useGetMyNotificationsApi(notificationListParams, {
    query: {
      select: (response) => response.data?.content ?? [],
    },
  });
};
