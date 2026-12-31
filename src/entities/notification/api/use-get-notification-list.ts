import { keepPreviousData } from '@tanstack/react-query';

import type { ApiError } from '@/shared/api/api-error';
import {
  getGetMyNotificationsApiInfiniteQueryKey,
  type NotificationListItemResponse,
  useGetMyNotificationsApiInfinite,
} from '@/shared/api/generated';

const NOTIFICATION_LIST_PAGE_SIZE = 20;

type Category = NotificationListItemResponse['category'];

export const getNotificationListQueryKey = (params?: { size: number; viewerId?: string; category?: Category }) =>
  getGetMyNotificationsApiInfiniteQueryKey(params);

export const useGetNotificationList = (viewerId?: string, category?: Category) => {
  const params = { size: NOTIFICATION_LIST_PAGE_SIZE, category };

  return useGetMyNotificationsApiInfinite<NotificationListItemResponse[], ApiError>(params, {
    query: {
      queryKey: getNotificationListQueryKey({ ...params, viewerId }),
      staleTime: 0,
      placeholderData: keepPreviousData,
      getNextPageParam: (lastPage) => lastPage.data?.nextCursor ?? undefined,
      initialPageParam: undefined as string | undefined,
      select: ({ pages }) => pages.flatMap(({ data }) => data?.content ?? []),
    },
  });
};
