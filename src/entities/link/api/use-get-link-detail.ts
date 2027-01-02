'use client';

import { useEffect, useEffectEvent } from 'react';

import { getLinkDetailQueryKey } from '@/entities/link/api/link-detail-query';
import type { ApiError } from '@/shared/api/api-error';
import { type LinkContentDetailResponse, useGetLinkContentDetailApi } from '@/shared/api/generated';

const PREVIEW_INTERVAL_MS = 2_000;
const PREVIEW_LIMIT_MS = 30_000;

export const useGetLinkDetail = (linkId: string) => {
  const detail = useGetLinkContentDetailApi<LinkContentDetailResponse | undefined, ApiError>(linkId, {
    query: {
      queryKey: getLinkDetailQueryKey(linkId),
      select: (response) => response.data,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
    },
  });

  const refreshPreview = useEffectEvent(() => {
    if (detail.isFetching || detail.isError) return;
    if (detail.data?.previewStatus !== 'PENDING') return false;
    void detail.refetch({ cancelRefetch: false });
  });

  useEffect(() => {
    const deadline = Date.now() + PREVIEW_LIMIT_MS;
    const timer = setInterval(() => {
      if (Date.now() >= deadline || refreshPreview() === false) clearInterval(timer);
    }, PREVIEW_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [linkId]);

  return detail;
};
