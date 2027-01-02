import { dehydrate, HydrationBoundary, QueryClient } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { cookies } from 'next/headers';

import { prefetchGetRooms } from '@/entities/room';
import { ROOMS_PATH } from '@/shared/config/navigation';
import { ROOM_LIST_GUIDE, RoomListView } from '@/views/room-list';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: '방',
  description: ROOM_LIST_GUIDE,
  alternates: { canonical: ROOMS_PATH },
};

export default async function Page() {
  const queryClient = new QueryClient();
  const cookieHeader = (await cookies()).toString();

  await prefetchGetRooms(queryClient, {
    options: {
      cache: 'no-store',
      cookieHeader,
    },
  });

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <RoomListView />
    </HydrationBoundary>
  );
}
