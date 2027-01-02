'use client';

import { useGetRoomDetail } from '@/entities/room';
import { LoadErrorState } from '@/shared/ui/load-error-state';
import { RoomDetailFallback } from '@/views/room-detail/ui/room-detail-fallback';
import { RoomDetailSkeleton } from '@/views/room-detail/ui/room-detail-skeleton';
import { RoomHeader } from '@/views/room-detail/ui/room-header';
import { RoomConversation } from '@/widgets/room-conversation';

const LOAD_ERROR_TITLE = '방을 불러오지 못했어요.';

type Props = {
  roomId: string;
};

export function RoomDetailView({ roomId }: Props) {
  const { data: room, error, isPending, refetch } = useGetRoomDetail(roomId);

  if (room) {
    // 페이지는 스크롤하지 않고 방 머리 아래의 대화만 스크롤하도록 화면 높이에 맞춘다.
    return (
      <div className="h-room-screen flex flex-col">
        <RoomHeader room={room} />
        <RoomConversation key={roomId} room={room} />
      </div>
    );
  }
  if (isPending) return <RoomDetailSkeleton />;
  if (error?.httpStatus === 404) return <RoomDetailFallback />;

  return <LoadErrorState title={LOAD_ERROR_TITLE} onRetry={refetch} />;
}
