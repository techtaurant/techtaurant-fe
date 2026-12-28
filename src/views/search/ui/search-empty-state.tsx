import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/shared/ui/empty';

type Props = {
  icon: LucideIcon;
  title: string;
  description: string;
  children?: ReactNode;
};

export function SearchEmptyState({ icon: Icon, title, description, children }: Props) {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia>
          <Icon aria-hidden className="text-muted-foreground size-12" />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>
          {/* 좁은 화면에서 한국어 낱말 가운데가 줄바꿈되지 않게 한다. */}
          <span className="break-keep">{description}</span>
        </EmptyDescription>
      </EmptyHeader>
      {children && <EmptyContent>{children}</EmptyContent>}
    </Empty>
  );
}
