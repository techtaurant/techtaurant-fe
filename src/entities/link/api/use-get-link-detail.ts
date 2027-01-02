import type { QueryClient } from '@tanstack/react-query';

import type { ApiError } from '@/shared/api/api-error';
import type { CustomFetchInit } from '@/shared/api/custom-fetch';
import {
  getGetLinkContentDetailApiQueryKey,
  getLinkContentDetailApi,
  type LinkContentDetailResponse,
  useGetLinkContentDetailApi,
} from '@/shared/api/generated';
import { prefetchDetailQuery } from '@/shared/api/prefetch-detail-query';

export const getLinkDetailQueryKey = (linkId: string) => getGetLinkContentDetailApiQueryKey(linkId);

export const useGetLinkDetail = (linkId: string) =>
  useGetLinkContentDetailApi<LinkContentDetailResponse | undefined, ApiError>(linkId, {
    query: {
      queryKey: getLinkDetailQueryKey(linkId),
      select: (response) => response.data,
    },
  });

export const fetchLinkDetail = (queryClient: QueryClient, linkId: string, options: CustomFetchInit) =>
  prefetchDetailQuery(queryClient, {
    queryKey: getLinkDetailQueryKey(linkId),
    queryFn: () => getLinkContentDetailApi(linkId, { ...options, cache: 'no-store' }),
  });
