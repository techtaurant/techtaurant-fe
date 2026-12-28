import type { QueryClient } from '@tanstack/react-query';

import type { CustomFetchInit } from '@/shared/api/custom-fetch';
import { getGetOrganizationApiQueryKey, getOrganizationApi, useGetOrganizationApi } from '@/shared/api/generated';
import { prefetchDetailQuery } from '@/shared/api/prefetch-detail-query';

type Params = {
  organizationId: string;
  options?: CustomFetchInit;
};

export const getOrganizationQueryKey = (organizationId: string) => {
  return getGetOrganizationApiQueryKey(organizationId);
};

export const useGetOrganization = (organizationId: string) => {
  return useGetOrganizationApi(organizationId, {
    query: {
      queryKey: getOrganizationQueryKey(organizationId),
      select: (response) => response.data,
    },
  });
};

export const fetchOrganization = (queryClient: QueryClient, { organizationId, options }: Params) => {
  return prefetchDetailQuery(queryClient, {
    queryKey: getOrganizationQueryKey(organizationId),
    queryFn: () => getOrganizationApi(organizationId, options),
  });
};
