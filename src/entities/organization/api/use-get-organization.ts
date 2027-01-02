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

// 글쓰기에서 돌아와도 조직 캐시에 남은 역할이 어느 계정의 것인지 구분한다.
export const getOrganizationViewerQueryKey = (organizationId: string) =>
  [...getOrganizationQueryKey(organizationId), 'viewer'] as const;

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
