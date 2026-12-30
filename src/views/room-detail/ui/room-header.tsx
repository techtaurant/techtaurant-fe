import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';

import { RoomMembershipActions } from '@/features/room-membership';
import type { RoomResponse } from '@/shared/api/generated';
import { ROOMS_PATH } from '@/shared/config/navigation';
import { cn } from '@/shared/lib/cn';
import { getHueGradientStartClass, getHueNumber } from '@/shared/lib/hue';
import { buttonVariants } from '@/shared/ui/button';
import { PageColumn } from '@/shared/ui/page-column';
import { getRoomDescription } from '@/views/room-detail/lib/get-room-description';

const ROOM_LIST_LINK_LABEL = '방 목록으로';

type Props = {
  room: RoomResponse;
};

// 방 색에서 바탕으로 흐르는 띠다. 768px부터는 본문 패널 위에 그리므로 끝 색과 위 모서리를 패널에 맞춘다.
export function RoomHeader({ room }: Props) {
  return (
    <header
      className={cn(
        'to-background text-foreground md:rounded-t-card md:to-card bg-linear-to-b',
        getHueGradientStartClass(getHueNumber(room.id)),
      )}
    >
      <PageColumn>
        <div className="flex flex-col gap-4 pb-8">
          {/* 이름이 여러 줄이 되어도 링크는 첫 줄에 맞춘다. */}
          <div className="flex items-start gap-2">
            <Link
              href={ROOMS_PATH}
              aria-label={ROOM_LIST_LINK_LABEL}
              className={buttonVariants({ variant: 'ghost', size: 'icon-touch' })}
            >
              <ArrowLeft aria-hidden />
            </Link>
            <h1 className="min-w-0 flex-1 text-3xl wrap-break-word">#{room.name}</h1>
          </div>
          <div className="flex flex-col gap-1">
            <p className="text-base wrap-break-word">{getRoomDescription(room)}</p>
            <p className="text-sm">참여 {room.memberCount.toLocaleString('ko-KR')}명</p>
          </div>
          <RoomMembershipActions roomId={room.id} />
        </div>
      </PageColumn>
    </header>
  );
}
