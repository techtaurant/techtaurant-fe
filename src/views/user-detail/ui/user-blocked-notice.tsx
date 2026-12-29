import { UserX } from 'lucide-react';

import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/shared/ui/empty';

const TITLE = '차단한 사용자예요';
const DESCRIPTION = '차단을 해제하면 글과 메시지를 다시 볼 수 있어요.';

export function UserBlockedNotice() {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia>
          <UserX aria-hidden className="text-muted-foreground size-12" />
        </EmptyMedia>
        <EmptyTitle>
          <h2>{TITLE}</h2>
        </EmptyTitle>
        <EmptyDescription>{DESCRIPTION}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}
