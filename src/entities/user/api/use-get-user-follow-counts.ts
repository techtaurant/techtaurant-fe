import { getGetFollowCountsApiQueryKey, useGetFollowCountsApi } from '@/shared/api/generated';

export const getUserFollowCountsQueryKey = (userId: string) => {
  return getGetFollowCountsApiQueryKey(userId);
};

export const useGetUserFollowCounts = (userId: string) => {
  return useGetFollowCountsApi(userId, {
    query: {
      queryKey: getUserFollowCountsQueryKey(userId),
      select: (response) => response.data,
    },
  });
};
