import type { LucideIcon } from 'lucide-react';
import Link from 'next/link';

import { cn } from '@/shared/lib/cn';
import { buttonVariants } from '@/shared/ui/button';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/shared/ui/empty';

type Props = {
  icon: LucideIcon;
  title: string;
  description: string;
  actionLabel: string;
  actionHref: string;
};

export function UserTabEmpty({ icon: Icon, title, description, actionLabel, actionHref }: Props) {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia>
          <Icon aria-hidden className="text-muted-foreground size-12" />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        {/* 남의 프로필에서는 팔로우 버튼이 초록 채움이라 여기는 테두리 버튼으로 둔다. */}
        <Link href={actionHref} className={cn(buttonVariants({ variant: 'outline' }))}>
          {actionLabel}
        </Link>
      </EmptyContent>
    </Empty>
  );
}
