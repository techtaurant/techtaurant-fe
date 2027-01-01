'use client';

import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

import { getPostListQueryKey } from '@/entities/post-list';
import { useGetMe } from '@/entities/user';
import { ApiError } from '@/shared/api/api-error';
import { organizationContentQueryFilters } from '@/shared/api/refresh-cached-lists';

const VIEWER_QUERY_KEY = ['organization-viewer-id'] as const;

export const useOrganizationViewer = (serverViewerId?: string | null) => {
  const { data: me, error, isSuccess, isFetched, isPending, isFetching, isFetchedAfterMount } = useGetMe();
  const { data: previousViewerId } = useQuery<string | null>({
    queryKey: VIEWER_QUERY_KEY,
    queryFn: skipToken,
    initialData: serverViewerId,
    gcTime: Infinity,
  });

  const isLoggedOut = error instanceof ApiError && error.httpStatus === 401;
  const viewerId = isLoggedOut ? null : isSuccess ? (me?.id ?? null) : previousViewerId;

  // 마운트 후 첫 결과를 받았다면 재조회 중에도 하위 화면의 구독을 유지한다.
  const isCheckingAgain = !!previousViewerId && isFetched && isPending && !isFetchedAfterMount;

  return {
    viewerId,
    hasCheckedLogin: isFetched,
    isCheckingLogin: isFetching && !isFetchedAfterMount,
    isViewerUnknown: !!error && !isLoggedOut && previousViewerId !== null,
    isChangingViewer: isCheckingAgain || (previousViewerId !== undefined && previousViewerId !== viewerId),
  };
};

export const useResetOrganizationQueries = () => {
  const queryClient = useQueryClient();
  const router = useRouter();
  const { viewerId } = useOrganizationViewer();

  useEffect(() => {
    if (viewerId === undefined) return;
    const previousViewerId = queryClient.getQueryData(VIEWER_QUERY_KEY);
    if (previousViewerId === viewerId) return;
    queryClient.setQueryData(VIEWER_QUERY_KEY, viewerId);
    if (previousViewerId !== undefined) {
      void queryClient.resetQueries(organizationContentQueryFilters);
      queryClient.removeQueries({
        queryKey: getPostListQueryKey(),
        predicate: ({ queryKey: [, , scope] }) =>
          scope === 'user' || (!!scope && typeof scope === 'object' && 'authorId' in scope),
      });
      queryClient.removeQueries({
        predicate: ({ queryKey: [url] }) =>
          typeof url === 'string' && /\/open-api\/users\/[^/]+(?:\/categories)?$/.test(url),
      });
      router.refresh();
    }
  }, [queryClient, router, viewerId]);
};
