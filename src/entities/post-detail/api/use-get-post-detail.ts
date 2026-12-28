import type { QueryClient } from '@tanstack/react-query';

import { type CustomFetchInit } from '@/shared/api/custom-fetch';
import { getGetPostDetailApiQueryKey, getPostDetailApi, useGetPostDetailApi } from '@/shared/api/generated';
import { prefetchDetailQuery } from '@/shared/api/prefetch-detail-query';

type Params = {
  options?: CustomFetchInit;
  postId: string;
};

export const getPostDetailQueryKey = (postId: string) => {
  return getGetPostDetailApiQueryKey(postId);
};

export const useGetPostDetail = (postId: string) => {
  return useGetPostDetailApi(postId, {
    query: {
      queryKey: getPostDetailQueryKey(postId),
      select: (response) => response.data,
    },
  });
};

export const fetchPostDetail = (queryClient: QueryClient, { options, postId }: Params) => {
  return prefetchDetailQuery(queryClient, {
    queryKey: getPostDetailQueryKey(postId),
    queryFn: () => getPostDetailApi(postId, options),
  });
};
