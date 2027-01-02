import Link from 'next/link';

import { formatRoomPeople } from '@/entities/room';
import type { RoomResponse } from '@/shared/api/generated';
import { getRoomPath } from '@/shared/config/navigation';
import { cn } from '@/shared/lib/cn';
import { getHueBackgroundClass, getHueNumber } from '@/shared/lib/hue';
import { Card, CardHeader } from '@/shared/ui/card';
import { Skeleton } from '@/shared/ui/skeleton';
import {
  getSuggestedRoomsTitle,
  SUGGESTED_ROOM_COUNT,
  useSuggestedRooms,
} from '@/views/search/model/use-suggested-rooms';

const GRID = 'grid grid-cols-2 gap-2 md:grid-cols-4';

export function SuggestedRooms() {
  const { rooms, isPending } = useSuggestedRooms();
  if (rooms.length) return <ActiveRoomTiles rooms={rooms} />;
  if (!isPending) return null;

  return (
    <div aria-hidden className={GRID}>
      {Array.from({ length: SUGGESTED_ROOM_COUNT }, (_, index) => (
        <Skeleton key={index} className="h-28" />
      ))}
    </div>
  );
}

export function ActiveRoomTiles({ rooms }: { rooms: RoomResponse[] }) {
  return (
    <section aria-labelledby="active-rooms-heading" className="flex flex-col gap-3">
      <h2 id="active-rooms-heading" className="text-2xl font-bold">
        {getSuggestedRoomsTitle(rooms)}
      </h2>
      <ul data-testid="active-room-tiles" className={GRID}>
        {rooms.map((room) => (
          <li key={room.id}>
            <Link
              href={getRoomPath(room.id)}
              className="group rounded-card focus-visible:ring-ring/50 block h-full transition duration-200 ease-out outline-none focus-visible:ring-3 active:scale-97 motion-reduce:transition-none motion-reduce:active:scale-100"
            >
              <Card className="relative h-full min-h-28">
                <span
                  aria-hidden
                  className={cn(
                    'absolute inset-0 transition duration-200 ease-out group-hover:brightness-110 motion-reduce:transition-none',
                    getHueBackgroundClass(getHueNumber(room.id)),
                  )}
                />
                <CardHeader className="relative">
                  <h3 className="text-foreground text-lg font-bold wrap-anywhere">#{room.name}</h3>
                  <p className="text-foreground text-sm">{formatRoomPeople(room)}</p>
                </CardHeader>
              </Card>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
