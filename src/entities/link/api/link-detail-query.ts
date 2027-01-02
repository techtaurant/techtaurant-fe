import type { QueryClient } from '@tanstack/react-query';

import type { CustomFetchInit } from '@/shared/api/custom-fetch';
import { getGetLinkContentDetailApiQueryKey, getLinkContentDetailApi } from '@/shared/api/generated';
import { prefetchDetailQuery } from '@/shared/api/prefetch-detail-query';

export const getLinkDetailQueryKey = (linkId: string) => getGetLinkContentDetailApiQueryKey(linkId);

export const fetchLinkDetail = (queryClient: QueryClient, linkId: string, options: CustomFetchInit) =>
  prefetchDetailQuery(queryClient, {
    queryKey: getLinkDetailQueryKey(linkId),
    queryFn: () => getLinkContentDetailApi(linkId, { ...options, cache: 'no-store' }),
  });
