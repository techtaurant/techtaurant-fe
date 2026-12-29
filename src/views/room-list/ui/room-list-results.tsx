'use client';

import { useGetRooms } from '@/entities/room';
import { Observer } from '@/shared/ui/intersection-observer';
import { LoadErrorState } from '@/shared/ui/load-error-state';
import { ROOM_LIST_GUIDE } from '@/views/room-list/config/constants';
import { RoomListEmpty } from '@/views/room-list/ui/room-list-empty';
import { RoomListRow } from '@/views/room-list/ui/room-list-row';
import { RoomListSkeleton } from '@/views/room-list/ui/room-list-skeleton';

const LIST_LABEL = '모든 방';
const LOAD_ERROR_TITLE = '방 목록을 불러오지 못했어요.';

export function RoomListResults() {
  const {
    data: rooms,
    fetchNextPage,
    hasNextPage,
    isFetching,
    isFetchNextPageError,
    isPending,
    refetch,
  } = useGetRooms({});

  const loadNextPage = () => {
    if (isFetching) return;
    fetchNextPage({ cancelRefetch: false });
  };

  if (isPending) return <RoomListSkeleton />;
  if (!rooms) return <LoadErrorState title={LOAD_ERROR_TITLE} onRetry={refetch} />;
  if (rooms.length === 0) return <RoomListEmpty />;

  return (
    <>
      <nav aria-label={LIST_LABEL}>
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
      {hasNextPage && !isFetchNextPageError && <Observer onEnter={loadNextPage} />}
      {!hasNextPage && <p className="text-muted-foreground text-xs">{ROOM_LIST_GUIDE}</p>}
    </>
  );
}
