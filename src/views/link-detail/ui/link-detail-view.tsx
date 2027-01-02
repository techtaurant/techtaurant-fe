'use client';

import { useGetLinkDetail } from '@/entities/link';
import { LoadErrorState } from '@/shared/ui/load-error-state';
import { LinkDetailFallback } from '@/views/link-detail/ui/link-detail-fallback';
import { LinkDetailSkeleton } from '@/views/link-detail/ui/link-detail-skeleton';
import { LinkHero } from '@/views/link-detail/ui/link-hero';

const LOAD_ERROR = '링크를 불러오지 못했어요.';

export function LinkDetailView({ linkId }: { linkId: string }) {
  const { data, error, errorUpdatedAt, isPending, isFetching, refetch } = useGetLinkDetail(linkId);

  if (error?.httpStatus === 404) return <LinkDetailFallback />;
  if (isPending && !errorUpdatedAt) return <LinkDetailSkeleton />;
  if (error || !data) {
    return (
      <LoadErrorState title={LOAD_ERROR} retryDisabled={isFetching} onRetry={() => refetch({ cancelRefetch: false })} />
    );
  }

  return <LinkHero link={data} />;
}
