import { getGetMyBannedUsersApiQueryKey, useGetMyBannedUsersApi } from '@/shared/api/generated';

export const getMyBannedUsersQueryKey = () => {
  return getGetMyBannedUsersApiQueryKey();
};

export const useGetMyBannedUsers = ({ enabled = true } = {}) => {
  return useGetMyBannedUsersApi({
    query: {
      enabled,
      select: (response) => response.data ?? [],
    },
  });
};
