import type { QueryClient } from '@tanstack/react-query';

import type { CustomFetchInit } from '@/shared/api/custom-fetch';
import { getGetUserProfileApiQueryKey, getUserProfileApi, useGetUserProfileApi } from '@/shared/api/generated';
import { prefetchDetailQuery } from '@/shared/api/prefetch-detail-query';

type Params = {
  userId: string;
  options?: CustomFetchInit;
};

export const getUserProfileQueryKey = (userId: string) => {
  return getGetUserProfileApiQueryKey(userId);
};

export const useGetUserProfile = (userId: string) => {
  return useGetUserProfileApi(userId, {
    query: {
      queryKey: getUserProfileQueryKey(userId),
      select: (response) => response.data,
    },
  });
};

export const fetchUserProfile = (queryClient: QueryClient, { userId, options }: Params) => {
  return prefetchDetailQuery(queryClient, {
    queryKey: getUserProfileQueryKey(userId),
    queryFn: () => getUserProfileApi(userId, options),
  });
};
