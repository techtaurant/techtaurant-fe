import type { QueryClient } from '@tanstack/react-query';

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

export const getOrganizationPostListQueryKey = (organizationId: string) => {
  return getGetOrganizationPostsApiInfiniteQueryKey(organizationId);
};

export const useGetOrganizationPostList = (organizationId: string) => {
  return useGetOrganizationPostsApiInfinite(organizationId, undefined, {
    query: {
      getNextPageParam: (lastPage) => lastPage.data?.nextCursor ?? undefined,
      initialPageParam: undefined as string | undefined,
      queryKey: getOrganizationPostListQueryKey(organizationId),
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
