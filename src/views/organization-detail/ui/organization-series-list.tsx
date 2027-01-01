'use client';

import { Library } from 'lucide-react';

import { useGetOrganizationSeries } from '@/entities/series';
import type { SeriesListItemResponse } from '@/shared/api/generated';
import { cn } from '@/shared/lib/cn';
import { getHueBackgroundClass, getHueNumber } from '@/shared/lib/hue';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/shared/ui/empty';
import { LoadErrorState } from '@/shared/ui/load-error-state';
import { Skeleton } from '@/shared/ui/skeleton';

const LIST_LABEL = '조직 시리즈';
const LOADING_LABEL = '시리즈를 불러오는 중';
const LOAD_ERROR_TITLE = '시리즈를 불러오지 못했어요.';
const EMPTY_TITLE = '아직 시리즈가 없어요';
const EMPTY_DESCRIPTION = '여러 편으로 이어지는 글을 시리즈로 묶으면 여기에 모여요.';
const SKELETON_TILE_COUNT = 3;

const tileGridClasses = 'grid grid-cols-2 gap-4 sm:grid-cols-3';
const tileClasses = 'flex w-full flex-col gap-3 p-2';

type Props = {
  organizationId: string;
};

export function OrganizationSeriesList({ organizationId }: Props) {
  const { data: organizationSeries, isFetched, isFetching, refetch } = useGetOrganizationSeries(organizationId);

  if (!isFetched) return <OrganizationSeriesListSkeleton />;
  if (!organizationSeries)
    return <LoadErrorState title={LOAD_ERROR_TITLE} onRetry={refetch} retryDisabled={isFetching} />;
  if (organizationSeries.length === 0) return <OrganizationWithoutSeries />;

  return (
    <ul aria-label={LIST_LABEL} className={tileGridClasses}>
      {organizationSeries.map((series) => (
        <li key={series.id}>
          <SeriesTile organizationId={organizationId} series={series} />
        </li>
      ))}
    </ul>
  );
}

type SeriesTileProps = {
  organizationId: string;
  series: SeriesListItemResponse;
};

function SeriesTile({ organizationId, series }: SeriesTileProps) {
  return (
    <div className={tileClasses}>
      <span
        aria-hidden
        className={cn(
          'rounded-card text-foreground flex aspect-square w-full items-center justify-center',
          getHueBackgroundClass(getHueNumber(organizationId)),
        )}
      >
        <Library className="size-12" />
      </span>
      <span className="flex flex-col gap-1">
        <span className="text-base font-bold wrap-anywhere break-keep">{series.title}</span>
        <span className="text-muted-foreground text-sm">{series.postCount}편</span>
      </span>
    </div>
  );
}

function OrganizationSeriesListSkeleton() {
  return (
    <div role="status" aria-label={LOADING_LABEL} className={tileGridClasses}>
      {Array.from({ length: SKELETON_TILE_COUNT }, (_, index) => (
        <div key={index} className={tileClasses}>
          <Skeleton className="aspect-square w-full" />
          <div className="flex flex-col gap-1">
            <Skeleton className="h-6 w-3/4" />
            <Skeleton className="h-5 w-10" />
          </div>
        </div>
      ))}
    </div>
  );
}

function OrganizationWithoutSeries() {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia>
          <Library aria-hidden className="text-muted-foreground size-12" />
        </EmptyMedia>
        <EmptyTitle>{EMPTY_TITLE}</EmptyTitle>
        <EmptyDescription>
          <span className="break-keep">{EMPTY_DESCRIPTION}</span>
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}
