import { keepPreviousData, type QueryClient } from '@tanstack/react-query';

import type { CustomFetchInit } from '@/shared/api/custom-fetch';
import {
  getGetOrganizationPostsApiInfiniteQueryKey,
  prefetchGetOrganizationPostsApiInfiniteQuery,
  useGetOrganizationPostsApiInfinite,
} from '@/shared/api/generated';

type PrefetchParams = {
  organizationId: string;
  options?: CustomFetchInit;
};

export const getOrganizationPostListQueryKey = (organizationId: string, categoryId?: string) => {
  return getGetOrganizationPostsApiInfiniteQueryKey(organizationId, categoryId ? { categoryId } : undefined);
};

export const useGetOrganizationPostList = (organizationId: string, categoryId?: string) => {
  return useGetOrganizationPostsApiInfinite(organizationId, categoryId ? { categoryId } : undefined, {
    query: {
      getNextPageParam: (lastPage) => lastPage.data?.nextCursor ?? undefined,
      initialPageParam: undefined as string | undefined,
      placeholderData: keepPreviousData,
      queryKey: getOrganizationPostListQueryKey(organizationId, categoryId),
      select: (data) => data.pages.flatMap(({ data }) => data?.content ?? []),
    },
  });
};

export const prefetchGetOrganizationPostList = (
  queryClient: QueryClient,
  { organizationId, options }: PrefetchParams,
) => {
  return prefetchGetOrganizationPostsApiInfiniteQuery(queryClient, organizationId, undefined, {
    request: options,
    query: {
      getNextPageParam: (lastPage) => lastPage.data?.nextCursor ?? undefined,
      initialPageParam: undefined as string | undefined,
      queryKey: getOrganizationPostListQueryKey(organizationId),
    },
  });
};
