'use client';

import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { useGetMe } from '@/entities/user';
import { ApiError } from '@/shared/api/api-error';
import { organizationContentQueryFilters } from '@/shared/api/refresh-cached-lists';

const VIEWER_QUERY_KEY = ['organization-viewer-id'] as const;

export const useOrganizationViewer = () => {
  const { data: me, error, isSuccess, isFetched, isPending } = useGetMe();
  const { data: previousViewerId } = useQuery<string | null>({
    queryKey: VIEWER_QUERY_KEY,
    queryFn: skipToken,
    gcTime: Infinity,
  });

  const isLoggedOut = error instanceof ApiError && error.httpStatus === 401;
  const viewerId = isLoggedOut ? null : isSuccess ? (me?.id ?? null) : previousViewerId;

  const isCheckingAgain = !!previousViewerId && isFetched && isPending;

  return {
    viewerId,
    hasCheckedLogin: isFetched,
    isChangingViewer: isCheckingAgain || (previousViewerId !== undefined && previousViewerId !== viewerId),
  };
};

export const useResetOrganizationQueries = () => {
  const queryClient = useQueryClient();
  const { viewerId } = useOrganizationViewer();

  useEffect(() => {
    if (viewerId === undefined) return;
    const previousViewerId = queryClient.getQueryData(VIEWER_QUERY_KEY);
    if (previousViewerId === viewerId) return;
    queryClient.setQueryData(VIEWER_QUERY_KEY, viewerId);
    if (previousViewerId !== undefined) {
      void queryClient.resetQueries(organizationContentQueryFilters);
    }
  }, [queryClient, viewerId]);
};
