import { BellOff } from 'lucide-react';
import Link from 'next/link';
import { type RefObject, useLayoutEffect, useRef, useState } from 'react';

import type { useGetNotificationList } from '@/entities/notification';
import { ROOMS_PATH } from '@/shared/config/navigation';
import { cn } from '@/shared/lib/cn';
import { buttonVariants } from '@/shared/ui/button';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/shared/ui/empty';
import { Observer } from '@/shared/ui/intersection-observer';
import { LoadErrorState } from '@/shared/ui/load-error-state';
import type { ActivityTab } from '@/views/activity/config/activity-tabs';
import { useReadNotificationsOnOpen } from '@/views/activity/model/use-read-notifications-on-open';
import { ActivityListSkeleton } from '@/views/activity/ui/activity-list-skeleton';
import { ActivityRow } from '@/views/activity/ui/activity-row';

const LOAD_ERROR_TITLE = '알림을 불러오지 못했어요.';
const EMPTY_TITLE = '아직 알림이 없어요';
const EMPTY_DESCRIPTION = '방에서 대화를 나누면 나에 대한 소식이 여기에 모여요.';
const ROOM_LIST_LINK_LABEL = '방 둘러보기';

type Props = {
  tab: ActivityTab;
  list: ReturnType<typeof useGetNotificationList>;
};

export function ActivityListError(props: { onRetry: () => void; retryDisabled?: boolean }) {
  return <LoadErrorState title={LOAD_ERROR_TITLE} {...props} />;
}

export function ActivityList({ tab, list }: Props) {
  const group = useRef<HTMLDivElement>(null);
  const { data: notifications = [], hasNextPage, isPlaceholderData } = list;
  const { isNewNotification } = useReadNotificationsOnOpen({
    hasUnreadRow: notifications.some(({ readAt }) => !readAt),
    isListFresh: list.isFetchedAfterMount && list.isSuccess,
  });
  if (list.isPending) return <ActivityListSkeleton />;
  if (list.isLoadingError) {
    return <ActivityListError onRetry={() => list.refetch()} />;
  }
  if (!notifications.some(({ actor }) => actor)) {
    if (isPlaceholderData) return <ActivityListSkeleton />;
    if (!hasNextPage) return <EmptyActivity tab={tab} />;
  }

  return (
    <>
      <div
        ref={group}
        role="list"
        aria-label={`${tab.label} 알림`}
        aria-busy={isPlaceholderData}
        className={cn('flex w-full flex-col gap-4 transition-opacity', isPlaceholderData && 'opacity-60')}
      >
        {notifications.map((notification) => (
          <ActivityRow key={notification.id} notification={notification} isNew={isNewNotification(notification)} />
        ))}
      </div>
      {!isPlaceholderData && <ActivityListEnd key={tab.value} list={list} group={group} />}
    </>
  );
}

function ActivityListEnd({ list, group }: { list: Props['list']; group: RefObject<HTMLDivElement | null> }) {
  const { hasNextPage, isFetching, isFetchingNextPage, errorUpdateCount } = list;
  const slot = useRef<HTMLDivElement>(null);
  const firstNewRow = useRef<number | null>(null);
  const [waiting, setWaiting] = useState(false);
  const [retry, setRetry] = useState<{ size: number; errors: number }>();
  const size = list.data?.length ?? 0;

  // 일반 재조회는 다음 쪽 오류 표시를 지우지만, 목록 초기화만 오류 횟수까지 비운다.
  const appended = retry !== undefined && size > retry.size;
  const needsRetry = hasNextPage && errorUpdateCount > 0 && !appended && (waiting || list.isFetchNextPageError);
  if (waiting !== needsRetry) setWaiting(needsRetry);
  if (retry && (!needsRetry || errorUpdateCount !== retry.errors)) setRetry(undefined);

  const loadMore = () => list.fetchNextPage({ cancelRefetch: false });

  const retryNextPage = async () => {
    if (isFetching || retry) return;
    firstNewRow.current = group.current?.childElementCount ?? 0;
    slot.current?.focus({ preventScroll: true });
    setRetry({ size, errors: errorUpdateCount });
    const result = await loadMore();
    // 다른 재조회가 요청을 취소하면 행도 오류 횟수도 늘지 않는다.
    if ((result.data?.length ?? 0) <= size && result.errorUpdateCount === errorUpdateCount) setRetry(undefined);
  };

  useLayoutEffect(() => {
    if (retry || isFetching || firstNewRow.current === null) return;
    if (document.activeElement === slot.current) {
      const target = needsRetry
        ? slot.current?.querySelector('button')
        : group.current?.children[firstNewRow.current]?.querySelector('a');
      if (!target && hasNextPage) return;
      target?.focus({ preventScroll: true });
    }
    firstNewRow.current = null;
  });

  return (
    <>
      <div ref={slot} tabIndex={-1} className="relative empty:not-focus:hidden">
        {needsRetry && (
          <div aria-hidden={!!retry} inert={!!retry} className={retry ? 'opacity-0' : undefined}>
            <ActivityListError onRetry={retryNextPage} retryDisabled={list.isRefetching} />
          </div>
        )}
        {retry && (
          <div className="absolute inset-0 flex flex-col justify-center">
            <ActivityListSkeleton rows={1} />
          </div>
        )}
      </div>
      {!needsRetry && isFetchingNextPage && <ActivityListSkeleton rows={1} />}
      {!needsRetry && hasNextPage && !isFetching && <Observer onEnter={() => void loadMore()} />}
    </>
  );
}

function EmptyActivity({ tab }: { tab: ActivityTab }) {
  const title = tab.value === 'all' ? EMPTY_TITLE : `${tab.label} 알림이 아직 없어요`;

  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia>
          <BellOff aria-hidden className="text-muted-foreground size-10" />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{EMPTY_DESCRIPTION}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Link href={ROOMS_PATH} className={buttonVariants({ variant: 'default' })}>
          {ROOM_LIST_LINK_LABEL}
        </Link>
      </EmptyContent>
    </Empty>
  );
}
