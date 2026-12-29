import type { QueryClient } from '@tanstack/react-query';

import type { CustomFetchInit } from '@/shared/api/custom-fetch';
import {
  getSearchOrganizationCategoriesApiQueryKey,
  prefetchSearchOrganizationCategoriesApiQuery,
  useSearchOrganizationCategoriesApi,
} from '@/shared/api/generated';

type PrefetchParams = {
  organizationId: string;
  options?: CustomFetchInit;
};

export const getOrganizationCategoriesQueryKey = (organizationId: string) => {
  return getSearchOrganizationCategoriesApiQueryKey(organizationId);
};

export const useSearchOrganizationCategories = (organizationId: string) => {
  return useSearchOrganizationCategoriesApi(organizationId, undefined, {
    query: {
      queryKey: getOrganizationCategoriesQueryKey(organizationId),
      select: (response) => response.data ?? [],
    },
  });
};

export const prefetchSearchOrganizationCategories = (
  queryClient: QueryClient,
  { organizationId, options }: PrefetchParams,
) => {
  return prefetchSearchOrganizationCategoriesApiQuery(queryClient, organizationId, undefined, {
    request: options,
    query: { queryKey: getOrganizationCategoriesQueryKey(organizationId) },
  });
};
