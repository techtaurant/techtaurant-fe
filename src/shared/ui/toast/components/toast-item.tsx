'use client';

import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';
import { ToastIcon } from '@/shared/ui/toast/components/toast-icon';
import type { Toast } from '@/shared/ui/toast/types/toast-types';

type Props = Pick<Toast, 'message' | 'options'> & {
  onActionClick: () => void;
};

export function ToastItem({ message, options, onActionClick }: Props) {
  const { action } = options;

  return (
    <div
      className={cn(
        'bg-toast-surface flex h-[36.3px] w-full items-center rounded-lg px-3 text-white shadow-2xl',
        action && 'pointer-events-auto',
      )}
    >
      <div className="flex min-w-0 items-center gap-2">
        <ToastIcon variant={options.variant} />
        <p className="truncate text-sm font-semibold text-white">{message}</p>
      </div>
      {action && (
        <Button
          className="bg-toast-cancel-surface hover:bg-toast-cancel-surface ml-auto h-6 shrink-0 px-2 text-xs font-semibold text-white"
          onClick={onActionClick}
        >
          {action.label}
        </Button>
      )}
    </div>
  );
}
