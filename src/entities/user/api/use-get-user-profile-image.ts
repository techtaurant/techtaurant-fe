import type { QueryClient } from '@tanstack/react-query';

import type { CustomFetchInit } from '@/shared/api/custom-fetch';
import {
  getGetUserProfileImagesApiQueryKey,
  getUserProfileImagesApi,
  useGetUserProfileImagesApi,
} from '@/shared/api/generated';
import { prefetchDetailQuery } from '@/shared/api/prefetch-detail-query';

type Params = {
  options?: CustomFetchInit;
  userId?: string;
};

export const fetchUserProfileImage = (queryClient: QueryClient, { userId, options }: Params) => {
  return prefetchDetailQuery(queryClient, {
    queryKey: getUserProfileImageQueryKey(userId),
    queryFn: () => getUserProfileImagesApi(toUserProfileImageParams(userId), options),
  });
};

const toUserProfileImageParams = (userId?: string) => {
  return {
    userIds: userId ? [userId] : [],
  };
};

export const getUserProfileImageQueryKey = (userId?: string) => {
  return getGetUserProfileImagesApiQueryKey(toUserProfileImageParams(userId));
};

export const useGetUserProfileImage = ({ options, userId }: Params) => {
  return useGetUserProfileImagesApi(toUserProfileImageParams(userId), {
    request: options,
    query: {
      enabled: Boolean(userId),
      queryKey: getUserProfileImageQueryKey(userId),
      select: (response) => response.data?.[0],
    },
  });
};
