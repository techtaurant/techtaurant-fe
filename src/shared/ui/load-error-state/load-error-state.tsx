import { CircleAlert } from 'lucide-react';

import { Button } from '@/shared/ui/button';
import { Empty, EmptyContent, EmptyHeader, EmptyMedia, EmptyTitle } from '@/shared/ui/empty';

const RETRY_LABEL = '다시 시도';

type Props = {
  title: string;
  onRetry: () => void;
  retryDisabled?: boolean;
};

export function LoadErrorState({ title, onRetry, retryDisabled }: Props) {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia>
          <CircleAlert aria-hidden className="text-muted-foreground size-12" />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
      </EmptyHeader>
      <EmptyContent>
        <Button
          variant="outline"
          disabled={retryDisabled}
          focusableWhenDisabled={retryDisabled}
          className="aria-disabled:cursor-not-allowed aria-disabled:active:translate-y-0"
          onClick={onRetry}
        >
          <span className={retryDisabled ? 'opacity-50' : undefined}>{RETRY_LABEL}</span>
        </Button>
      </EmptyContent>
    </Empty>
  );
}
