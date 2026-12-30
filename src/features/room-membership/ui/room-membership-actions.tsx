'use client';

import { Bell, BellOff, Check, Plus } from 'lucide-react';

import { useRoomMembership } from '@/features/room-membership/model/use-room-membership';
import { Button } from '@/shared/ui/button';
import { Skeleton } from '@/shared/ui/skeleton';
import { Toggle } from '@/shared/ui/toggle';

type Props = {
  roomId: string;
};

export function RoomMembershipActions({ roomId }: Props) {
  const { membership, isChecking, toggleJoin, toggleMute } = useRoomMembership(roomId);

  if (isChecking) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <Skeleton className="h-12 w-28 md:h-10" />
        <Skeleton className="h-11 w-28 md:h-9" />
      </div>
    );
  }
  // 내 상태를 읽지 못하면 틀린 글자를 보이지 않도록 비워 둔다.
  if (!membership) return null;

  const { isJoined, isMuted } = membership;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="outline" onClick={toggleJoin}>
        {isJoined ? <Check aria-hidden /> : <Plus aria-hidden />}
        {isJoined ? '참여 중' : '참여하기'}
      </Button>
      <Toggle variant="chip" size="chip" pressed={isMuted} onPressedChange={toggleMute}>
        {isMuted ? <BellOff aria-hidden /> : <Bell aria-hidden />}
        알림 끄기
      </Toggle>
    </div>
  );
}
