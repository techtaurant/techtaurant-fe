import { UserRoundX } from 'lucide-react';
import Link from 'next/link';

import { SEARCH_PATH } from '@/shared/config/navigation';
import { buttonVariants } from '@/shared/ui/button';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/shared/ui/empty';

const TITLE = '사용자를 찾을 수 없어요';
const DESCRIPTION = '주소가 잘못됐거나 없는 사용자예요.';
const SEARCH_LINK_LABEL = '사람 찾기';

export function UserDetailFallback() {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia>
          <UserRoundX aria-hidden className="text-muted-foreground size-12" />
        </EmptyMedia>
        <EmptyTitle>
          <h1>{TITLE}</h1>
        </EmptyTitle>
        <EmptyDescription>{DESCRIPTION}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Link href={SEARCH_PATH} className={buttonVariants({ variant: 'default' })}>
          {SEARCH_LINK_LABEL}
        </Link>
      </EmptyContent>
    </Empty>
  );
}
