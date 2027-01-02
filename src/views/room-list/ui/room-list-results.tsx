'use client';

import { useGetRooms } from '@/entities/room';
import { cn } from '@/shared/lib/cn';
import { Observer } from '@/shared/ui/intersection-observer';
import { LoadErrorState } from '@/shared/ui/load-error-state';
import { ROOM_LIST_GUIDE } from '@/views/room-list/config/constants';
import { RoomListEmpty } from '@/views/room-list/ui/room-list-empty';
import { RoomListRow } from '@/views/room-list/ui/room-list-row';
import { RoomListSkeleton } from '@/views/room-list/ui/room-list-skeleton';

const LIST_LABEL = '모든 방';
const LOAD_ERROR_TITLE = '방 목록을 불러오지 못했어요.';

type Props = {
  keyword: string;
  onClearSearch: () => void;
};

export function RoomListResults({ keyword, onClearSearch }: Props) {
  const {
    data: rooms,
    fetchNextPage,
    hasNextPage,
    isFetching,
    isFetchNextPageError,
    isPending,
    isPlaceholderData,
    isRefetching,
    refetch,
  } = useGetRooms({ params: keyword ? { keyword } : undefined });

  const loadNextPage = () => {
    if (isFetching) return;
    fetchNextPage({ cancelRefetch: false });
  };

  if (isPending) return <RoomListSkeleton />;
  if (!rooms) return <LoadErrorState title={LOAD_ERROR_TITLE} onRetry={refetch} />;
  if (rooms.length === 0) {
    // 앞 검색에 맞는 방이 없었으면 흐리게 둘 목록도 없다. 빈 상태는 새 답이 온 뒤에만 보인다.
    if (isPlaceholderData) return <RoomListSkeleton />;
    return <RoomListEmpty keyword={keyword} onClearSearch={onClearSearch} />;
  }

  const isLastPageShown = !hasNextPage && !isPlaceholderData;

  return (
    <>
      <nav aria-label={LIST_LABEL} className={cn('transition-opacity', isPlaceholderData && 'opacity-60')}>
        <ul className="flex flex-col gap-1">
          {rooms.map((room) => (
            <li key={room.id}>
              <RoomListRow room={room} />
            </li>
          ))}
        </ul>
      </nav>
      {/* 실패한 뒤에도 목록의 끝을 지켜보면 보이는 동안 계속 다시 부르므로, 다시 부르는 것은 버튼에 맡긴다. */}
      {isFetchNextPageError && <LoadErrorState title={LOAD_ERROR_TITLE} onRetry={loadNextPage} />}
      {/* 끝이 계속 보이면 알림이 다시 오지 않으므로, 방이 늘거나 다시 읽기가 끝나면 끝을 새로 지켜본다. */}
      {hasNextPage && !isFetchNextPageError && (
        <Observer key={`${rooms.length}-${isRefetching}`} onEnter={loadNextPage} />
      )}
      {isLastPageShown && <p className="text-muted-foreground text-xs">{ROOM_LIST_GUIDE}</p>}
    </>
  );
}
