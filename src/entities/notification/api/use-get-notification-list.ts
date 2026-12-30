import type { ApiError } from '@/shared/api/api-error';
import {
  getGetMyNotificationsApiInfiniteQueryKey,
  type NotificationListItemResponse,
  useGetMyNotificationsApiInfinite,
} from '@/shared/api/generated';

const NOTIFICATION_LIST_PAGE_SIZE = 20;

export const getNotificationListQueryKey = (params?: { size: number; viewerId?: string }) =>
  getGetMyNotificationsApiInfiniteQueryKey(params);

export const useGetNotificationList = (viewerId?: string) => {
  const params = { size: NOTIFICATION_LIST_PAGE_SIZE };

  return useGetMyNotificationsApiInfinite<NotificationListItemResponse[], ApiError>(params, {
    query: {
      queryKey: getNotificationListQueryKey({ ...params, viewerId }),
      getNextPageParam: (lastPage) => lastPage.data?.nextCursor ?? undefined,
      initialPageParam: undefined as string | undefined,
      select: ({ pages }) => pages.flatMap(({ data }) => data?.content ?? []),
    },
  });
};
