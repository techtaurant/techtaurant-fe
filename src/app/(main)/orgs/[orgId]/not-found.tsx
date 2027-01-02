import { Building2 } from 'lucide-react';
import Link from 'next/link';

import { HOME_PATH } from '@/shared/config/navigation';
import { cn } from '@/shared/lib/cn';
import { buttonVariants } from '@/shared/ui/button';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/shared/ui/empty';

const TITLE = '조직을 찾을 수 없어요';
const DESCRIPTION = '주소가 바뀌었거나 없어진 조직이에요.';
const HOME_LINK_LABEL = '홈으로 가기';

export default function NotFound() {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia>
          <Building2 aria-hidden className="text-muted-foreground size-12" />
        </EmptyMedia>
        <EmptyTitle>
          <h1>{TITLE}</h1>
        </EmptyTitle>
        <EmptyDescription>{DESCRIPTION}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        {/* cn으로 합치지 않으면 기본 투명 테두리가 outline의 테두리를 가린다. */}
        <Link href={HOME_PATH} className={cn(buttonVariants({ variant: 'outline' }))}>
          {HOME_LINK_LABEL}
        </Link>
      </EmptyContent>
    </Empty>
  );
}
