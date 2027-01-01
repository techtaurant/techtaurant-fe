'use client';

import { ChevronDown, Library } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useId, useState } from 'react';

import { useGetOrganizationSeries, useGetSeriesDetail } from '@/entities/series';
import { ApiError } from '@/shared/api/api-error';
import type { PostListItemResponse, SeriesListItemResponse } from '@/shared/api/generated';
import { getPostPath } from '@/shared/config/navigation';
import { cn } from '@/shared/lib/cn';
import { formatDisplayTime } from '@/shared/lib/format-date';
import { getHueBackgroundClass, getHueNumber } from '@/shared/lib/hue';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/shared/ui/empty';
import { Item, ItemContent, ItemDescription, ItemMedia } from '@/shared/ui/item';
import { LoadErrorState } from '@/shared/ui/load-error-state';
import { Skeleton } from '@/shared/ui/skeleton';

const LIST_LABEL = '조직 시리즈';
const LOADING_LABEL = '시리즈를 불러오는 중';
const LOAD_ERROR_TITLE = '시리즈를 불러오지 못했어요.';
const EMPTY_TITLE = '아직 시리즈가 없어요';
const EMPTY_DESCRIPTION = '여러 편으로 이어지는 글을 시리즈로 묶으면 여기에 모여요.';
const EPISODES_LOADING_LABEL = '회차를 불러오는 중';
const EPISODES_LOAD_ERROR_TITLE = '회차를 불러오지 못했어요.';
const NO_EPISODES_TITLE = '아직 담은 글이 없어요';
const SERIES_NOT_FOUND_STATUS_CODE = 10001;
const SKELETON_TILE_COUNT = 3;
const SKELETON_EPISODE_COUNT = 3;

const tileGridClasses = 'grid grid-cols-2 gap-4 sm:grid-cols-3';
const tileClasses = 'flex w-full flex-col gap-3 p-2';

type Props = {
  organizationId: string;
};

export function OrganizationSeriesList({ organizationId }: Props) {
  const { data: organizationSeries, isFetched, isFetching, refetch } = useGetOrganizationSeries(organizationId);
  const [openSeriesId, setOpenSeriesId] = useState<string | null>(null);
  const panelId = useId();

  if (!isFetched) return <OrganizationSeriesListSkeleton />;
  if (!organizationSeries)
    return <LoadErrorState title={LOAD_ERROR_TITLE} onRetry={refetch} retryDisabled={isFetching} />;
  if (organizationSeries.length === 0) return <OrganizationWithoutSeries />;

  const openSeries = organizationSeries.find((series) => series.id === openSeriesId);
  const toggleSeries = (seriesId: string) => setOpenSeriesId((currentId) => (currentId === seriesId ? null : seriesId));
  const closeDeletedSeries = () => {
    setOpenSeriesId(null);
    refetch();
  };

  return (
    <div className="flex flex-col gap-6">
      <ul aria-label={LIST_LABEL} className={tileGridClasses}>
        {organizationSeries.map((series) => (
          <li key={series.id}>
            <SeriesTile
              organizationId={organizationId}
              series={series}
              isOpen={series.id === openSeriesId}
              panelId={panelId}
              onToggle={() => toggleSeries(series.id)}
            />
          </li>
        ))}
      </ul>
      {openSeries && <SeriesEpisodePanel panelId={panelId} series={openSeries} onSeriesDeleted={closeDeletedSeries} />}
    </div>
  );
}

type SeriesTileProps = {
  organizationId: string;
  series: SeriesListItemResponse;
  isOpen: boolean;
  panelId: string;
  onToggle: () => void;
};

function SeriesTile({ organizationId, series, isOpen, panelId, onToggle }: SeriesTileProps) {
  return (
    <button
      type="button"
      aria-expanded={isOpen}
      aria-controls={isOpen ? panelId : undefined}
      onClick={onToggle}
      className={cn(
        tileClasses,
        'group/series-tile rounded-card hover:bg-muted/50 focus-visible:ring-ring/50 aria-expanded:bg-muted text-left transition-colors duration-150 ease-out outline-none focus-visible:ring-3 active:scale-97 motion-reduce:transition-none motion-reduce:active:scale-100',
      )}
    >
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
        <span className="text-muted-foreground flex items-center gap-1 text-sm">
          {series.postCount}편
          <ChevronDown
            aria-hidden
            className="size-4 transition-transform duration-150 ease-out group-aria-expanded/series-tile:rotate-180 motion-reduce:transition-none"
          />
        </span>
      </span>
    </button>
  );
}

type SeriesEpisodePanelProps = {
  panelId: string;
  series: SeriesListItemResponse;
  onSeriesDeleted: () => void;
};

function SeriesEpisodePanel({ panelId, series, onSeriesDeleted }: SeriesEpisodePanelProps) {
  const { data: seriesDetail, error, isFetched, isFetching, refetch } = useGetSeriesDetail(series.id);
  const isSeriesDeleted = error instanceof ApiError && error.customStatusCode === SERIES_NOT_FOUND_STATUS_CODE;
  const titleId = `${panelId}-title`;

  useEffect(() => {
    if (isSeriesDeleted) onSeriesDeleted();
  }, [isSeriesDeleted, onSeriesDeleted]);

  return (
    <Card id={panelId} role="region" aria-labelledby={titleId}>
      <CardHeader>
        <CardTitle>
          <h2 id={titleId} className="text-2xl font-bold wrap-anywhere break-keep">
            {series.title}
          </h2>
        </CardTitle>
        <CardDescription>
          {series.creatorName} 님이 만든 시리즈 · {series.postCount}편
        </CardDescription>
      </CardHeader>
      <CardContent>
        {!isFetched && <SeriesEpisodesSkeleton />}
        {isFetched && !seriesDetail && (
          <LoadErrorState title={EPISODES_LOAD_ERROR_TITLE} onRetry={refetch} retryDisabled={isFetching} />
        )}
        {seriesDetail && <SeriesEpisodeList seriesTitle={series.title} posts={seriesDetail.posts} />}
      </CardContent>
    </Card>
  );
}

type SeriesEpisodeListProps = {
  seriesTitle: string;
  posts: PostListItemResponse[];
};

function SeriesEpisodeList({ seriesTitle, posts }: SeriesEpisodeListProps) {
  if (posts.length === 0) return <p className="text-muted-foreground text-sm">{NO_EPISODES_TITLE}</p>;

  return (
    <ol aria-label={`${seriesTitle} 회차`} className="flex flex-col">
      {posts.map((post, postIndex) => (
        <li key={post.id}>
          <Item render={<Link href={getPostPath(post.id)} />}>
            <ItemMedia>
              <span className="text-muted-foreground w-6 text-center text-sm tabular-nums">{postIndex + 1}</span>
            </ItemMedia>
            <ItemContent>
              <span className="text-sm font-bold break-keep">{post.title}</span>
              <ItemDescription>
                <time dateTime={post.createdAt}>{formatDisplayTime(post.createdAt)}</time> · {post.readingMinutes}분
                읽기
              </ItemDescription>
            </ItemContent>
          </Item>
        </li>
      ))}
    </ol>
  );
}

function SeriesEpisodesSkeleton() {
  return (
    <div role="status" aria-label={EPISODES_LOADING_LABEL} className="flex flex-col">
      {Array.from({ length: SKELETON_EPISODE_COUNT }, (_, index) => (
        <div key={index} className="flex flex-col gap-1 px-3 py-2.5">
          <Skeleton className="h-5 w-3/4" />
          <Skeleton className="h-5 w-32" />
        </div>
      ))}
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
