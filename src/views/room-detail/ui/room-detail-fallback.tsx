import { SearchX } from 'lucide-react';
import Link from 'next/link';

import { ROOMS_PATH } from '@/shared/config/navigation';
import { cn } from '@/shared/lib/cn';
import { buttonVariants } from '@/shared/ui/button';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia } from '@/shared/ui/empty';

const TITLE = '방을 찾을 수 없어요';
const DESCRIPTION = '주소의 태그로 만들어진 방이 없어요. 다른 방에서 대화를 이어 가 보세요.';
const ROOM_LIST_LINK_LABEL = '방 둘러보기';

export function RoomDetailFallback() {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia>
          <SearchX aria-hidden className="text-muted-foreground size-12" />
        </EmptyMedia>
        <h1 className="text-2xl font-bold">{TITLE}</h1>
        <EmptyDescription>{DESCRIPTION}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        {/* cn으로 합치지 않으면 기본 투명 테두리가 outline의 테두리를 가린다. */}
        <Link href={ROOMS_PATH} className={cn(buttonVariants({ variant: 'outline' }))}>
          {ROOM_LIST_LINK_LABEL}
        </Link>
      </EmptyContent>
    </Empty>
  );
}
