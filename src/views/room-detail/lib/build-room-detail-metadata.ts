import type { Metadata } from 'next';

import type { RoomResponse } from '@/shared/api/generated';
import { getRoomPath } from '@/shared/config/navigation';
import type { SearchParamsLike } from '@/shared/lib/search-params';
import { getSearchParamValue } from '@/shared/lib/search-params';
import { getRoomDescription } from '@/views/room-detail/lib/get-room-description';

const HIDDEN_ROOM_METADATA: Metadata = {
  title: '방',
  robots: { index: false, follow: false },
};

export const buildRoomDetailMetadata = (room: RoomResponse | undefined, searchParams: SearchParamsLike): Metadata => {
  if (!room) return HIDDEN_ROOM_METADATA;

  const isFiltered = Boolean(getSearchParamValue(searchParams, 'filter'));

  return {
    title: `#${room.name}`,
    description: getRoomDescription(room),
    alternates: { canonical: getRoomPath(room.id) },
    ...(isFiltered && { robots: { index: false, follow: true } }),
  };
};
