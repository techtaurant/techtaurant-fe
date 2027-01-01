import type { QueryClient } from '@tanstack/react-query';

import type { CustomFetchInit } from '@/shared/api/custom-fetch';
import { prefetchSearchCategoriesApiQuery, useSearchCategoriesApi } from '@/shared/api/generated';

type Params = {
  enabled?: boolean;
  path: string;
  userId?: string;
};

export const useSearchCategories = ({ enabled = true, path, userId = '' }: Params) => {
  return useSearchCategoriesApi(
    userId,
    { path },
    {
      query: {
        enabled: enabled && !!userId,
        select: (response) => response.data ?? [],
      },
    },
  );
};

export const prefetchSearchCategories = (queryClient: QueryClient, userId: string, options?: CustomFetchInit) =>
  prefetchSearchCategoriesApiQuery(queryClient, userId, { path: '' }, { request: options });
