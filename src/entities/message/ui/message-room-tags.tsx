import Link from 'next/link';

import type { MessageRoomResponse } from '@/shared/api/generated';
import { getRoomPath } from '@/shared/config/navigation';

type Props = {
  rooms: MessageRoomResponse[];
};

export function MessageRoomTags({ rooms }: Props) {
  const [firstRoom, ...otherRooms] = rooms;
  if (!firstRoom) return null;

  return (
    <>
      <Link
        href={getRoomPath(firstRoom.id)}
        className="text-meta text-muted-foreground hover:text-foreground min-w-0 hover:underline"
      >
        #{firstRoom.name}
      </Link>
      {otherRooms.length > 0 && <span className="text-meta text-muted-foreground">외 {otherRooms.length}개 방</span>}
    </>
  );
}
