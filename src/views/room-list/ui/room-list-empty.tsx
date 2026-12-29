import { MessagesSquare } from 'lucide-react';

import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/shared/ui/empty';
import { ROOM_LIST_GUIDE } from '@/views/room-list/config/constants';

const NO_ROOM_TITLE = '아직 방이 없어요';

export function RoomListEmpty() {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia>
          <MessagesSquare aria-hidden className="text-muted-foreground size-12" />
        </EmptyMedia>
        <EmptyTitle>{NO_ROOM_TITLE}</EmptyTitle>
        <EmptyDescription>{ROOM_LIST_GUIDE}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}
