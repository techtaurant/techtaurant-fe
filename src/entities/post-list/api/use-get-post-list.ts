import type { QueryClient } from '@tanstack/react-query';
import { keepPreviousData } from '@tanstack/react-query';

import type { PostListApiParams } from '@/entities/post-list/model/post-list-filters';
import type { CustomFetchInit } from '@/shared/api/custom-fetch';
import {
  getGetPostsApiInfiniteQueryKey,
  prefetchGetPostsApiInfiniteQuery,
  useGetPostsApiInfinite,
} from '@/shared/api/generated';

type Params = {
  enabled?: boolean;
  params?: PostListApiParams;
  options?: CustomFetchInit;
};

export const getPostListQueryKey = (params?: PostListApiParams) => {
  return getGetPostsApiInfiniteQueryKey(params);
};

type ListParams = Params & { viewerId?: string | null };

export const useGetPostList = ({ enabled = true, options, params, viewerId }: ListParams) => {
  const key = getPostListQueryKey(params);
  return useGetPostsApiInfinite(params, {
    request: options,
    query: {
      enabled: enabled && viewerId !== null,
      getNextPageParam: (lastPage) => lastPage.data?.nextCursor ?? undefined,
      initialPageParam: undefined as string | undefined,
      // 기존 목록은 서버에서 미리 채운 키를 그대로 쓰고 선택기는 계정마다 구분한다.
      queryKey: viewerId === undefined ? key : [...key, viewerId],
      placeholderData: viewerId === undefined ? keepPreviousData : undefined,
      ...(viewerId !== undefined && { staleTime: 0 }),
      select: (data) => data.pages.flatMap(({ data }) => data?.content ?? []),
    },
  });
};

export const prefetchGetPostList = (queryClient: QueryClient, { options, params }: Params) => {
  return prefetchGetPostsApiInfiniteQuery(queryClient, params, {
    request: options,
    query: {
      getNextPageParam: (lastPage) => lastPage.data?.nextCursor ?? undefined,
      initialPageParam: undefined as string | undefined,
      queryKey: getPostListQueryKey(params),
    },
  });
};
