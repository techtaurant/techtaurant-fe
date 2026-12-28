import { CircleAlert } from 'lucide-react';

import { Button } from '@/shared/ui/button';
import { Empty, EmptyContent, EmptyHeader, EmptyMedia, EmptyTitle } from '@/shared/ui/empty';

const RETRY_LABEL = '다시 시도';

type Props = {
  title: string;
  onRetry: () => void;
};

export function LoadErrorState({ title, onRetry }: Props) {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia>
          <CircleAlert aria-hidden className="text-muted-foreground size-12" />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
      </EmptyHeader>
      <EmptyContent>
        <Button variant="outline" onClick={onRetry}>
          {RETRY_LABEL}
        </Button>
      </EmptyContent>
    </Empty>
  );
}
