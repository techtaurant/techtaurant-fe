import { BellOff } from 'lucide-react';
import Link from 'next/link';

import type { useGetNotificationList } from '@/entities/notification';
import { ROOMS_PATH } from '@/shared/config/navigation';
import { buttonVariants } from '@/shared/ui/button';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/shared/ui/empty';
import { Observer } from '@/shared/ui/intersection-observer';
import { ItemGroup } from '@/shared/ui/item';
import { LoadErrorState } from '@/shared/ui/load-error-state';
import { ActivityListSkeleton } from '@/views/activity/ui/activity-list-skeleton';
import { ActivityRow } from '@/views/activity/ui/activity-row';

const LIST_LABEL = '전체 알림';
const LOAD_ERROR_TITLE = '알림을 불러오지 못했어요.';
const EMPTY_TITLE = '아직 알림이 없어요';
const EMPTY_DESCRIPTION = '방에서 대화를 나누면 나에 대한 소식이 여기에 모여요.';
const ROOM_LIST_LINK_LABEL = '방 둘러보기';

type Props = {
  list: ReturnType<typeof useGetNotificationList>;
  onRead: (id: string) => void;
};

export function ActivityListError({ onRetry }: { onRetry: () => void }) {
  return <LoadErrorState title={LOAD_ERROR_TITLE} onRetry={onRetry} />;
}

export function ActivityList({ list, onRead }: Props) {
  const { data: notifications = [], hasNextPage, isFetching, isFetchingNextPage, isFetchNextPageError } = list;
  if (list.isPending) return <ActivityListSkeleton />;
  if (list.isLoadingError || list.error?.httpStatus === 401) {
    return <ActivityListError onRetry={() => list.refetch()} />;
  }
  if (!hasNextPage && !notifications.some(({ actor }) => actor)) return <EmptyActivity />;

  const loadMore = () => {
    void list.fetchNextPage({ cancelRefetch: false });
  };

  return (
    <>
      <ItemGroup aria-label={LIST_LABEL}>
        {notifications.map((notification) => (
          <ActivityRow key={notification.id} notification={notification} onRead={onRead} />
        ))}
      </ItemGroup>
      {isFetchingNextPage && <ActivityListSkeleton rows={1} />}
      {isFetchNextPageError && !isFetching && <ActivityListError onRetry={loadMore} />}
      {hasNextPage && !isFetching && !isFetchNextPageError && <Observer onEnter={loadMore} />}
    </>
  );
}

function EmptyActivity() {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia>
          <BellOff aria-hidden className="text-muted-foreground size-10" />
        </EmptyMedia>
        <EmptyTitle>{EMPTY_TITLE}</EmptyTitle>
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
