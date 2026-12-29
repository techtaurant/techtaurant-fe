import type { ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';
import { getHueBackgroundClass, getHueNumber } from '@/shared/lib/hue';

type Props = {
  roomId: string;
  children: ReactNode;
};

// 색은 방 id로 정해, 방 이름의 대소문자가 바뀌어도 그대로다.
export function RoomColorSquare({ roomId, children }: Props) {
  return (
    <span
      aria-hidden
      className={cn(
        'text-foreground flex size-10 shrink-0 items-center justify-center rounded-md text-base font-extrabold',
        getHueBackgroundClass(getHueNumber(roomId)),
      )}
    >
      {children}
    </span>
  );
}
