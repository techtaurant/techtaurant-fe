import { dehydrate, HydrationBoundary, QueryClient } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';

import { fetchRoomDetail, prefetchGetRoomMessages } from '@/entities/room';
import { getRoomApi } from '@/shared/api/generated';
import { isUuid } from '@/shared/lib/is-uuid';
import { buildRoomDetailMetadata, RoomDetailView } from '@/views/room-detail';

export const dynamic = 'force-dynamic';

type Props = {
  params: Promise<{ roomId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { roomId } = await params;
  if (!isUuid(roomId)) notFound();

  const roomSearchParams = await searchParams;

  try {
    const response = await getRoomApi(roomId, { cache: 'no-store' });

    return buildRoomDetailMetadata(response.data, roomSearchParams);
  } catch {
    return buildRoomDetailMetadata(undefined, roomSearchParams);
  }
}

export default async function Page({ params }: Props) {
  const { roomId: roomIdInPath } = await params;
  if (!isUuid(roomIdInPath)) notFound();

  // 서버가 돌려주는 id는 소문자라, 주소에 대문자가 섞여도 방 상세의 캐시 키가 그 id와 같게 맞춘다.
  const roomId = roomIdInPath.toLowerCase();

  const queryClient = new QueryClient();
  const cookieHeader = (await cookies()).toString();

  const options = { cache: 'no-store', cookieHeader } as const;
  await Promise.all([
    fetchRoomDetail(queryClient, { roomId, options }),
    prefetchGetRoomMessages(queryClient, { roomId, options }),
  ]);

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <RoomDetailView roomId={roomId} />
    </HydrationBoundary>
  );
}
