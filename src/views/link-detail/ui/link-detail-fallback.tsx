import { Link2Off } from 'lucide-react';
import Link from 'next/link';

import { getSearchPath } from '@/shared/config/navigation';
import { buttonVariants } from '@/shared/ui/button';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia } from '@/shared/ui/empty';

const TITLE = '링크를 찾을 수 없어요';
const DESCRIPTION = '지워졌거나 주소가 잘못됐을 수 있어요.';
const SEARCH = '링크 검색';
const SEARCH_LINKS = getSearchPath({ keyword: '', tab: 'links' });

export function LinkDetailFallback() {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia>
          <Link2Off aria-hidden className="text-muted-foreground size-12" />
        </EmptyMedia>
        <h1 className="text-2xl font-bold">{TITLE}</h1>
        <EmptyDescription>{DESCRIPTION}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Link href={SEARCH_LINKS} className={buttonVariants()}>
          {SEARCH}
        </Link>
      </EmptyContent>
    </Empty>
  );
}
