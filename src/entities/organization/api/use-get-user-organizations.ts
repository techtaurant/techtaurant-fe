import type { QueryClient } from '@tanstack/react-query';

import type { CustomFetchInit } from '@/shared/api/custom-fetch';
import {
  getGetUserOrganizationsApiQueryKey,
  prefetchGetUserOrganizationsApiQuery,
  useGetUserOrganizationsApi,
} from '@/shared/api/generated';

type Params = {
  userId: string;
  options?: CustomFetchInit;
};

export const getUserOrganizationsQueryKey = (userId: string) => getGetUserOrganizationsApiQueryKey(userId);

export const useGetUserOrganizations = (userId: string) => {
  return useGetUserOrganizationsApi(userId, {
    query: {
      select: (response) => response.data ?? [],
    },
  });
};

export const prefetchUserOrganizations = (queryClient: QueryClient, { userId, options }: Params) => {
  return prefetchGetUserOrganizationsApiQuery(queryClient, userId, { request: options });
};
