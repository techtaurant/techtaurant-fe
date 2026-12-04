'use client';

import { Toast } from '@base-ui/react/toast';

import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';
import { ToastIcon } from '@/shared/ui/toast/components/toast-icon';
import type { ToastData, ToastVariant } from '@/shared/ui/toast/types/toast-types';

type Props = {
  toast: Toast.Root.ToastObject<ToastData>;
  variant: ToastVariant;
};

export function ToastItem({ toast, variant }: Props) {
  const hasAction = Boolean(toast.actionProps);

  return (
    <Toast.Root
      toast={toast}
      className={cn(
        'bg-toast-surface flex h-[36.3px] w-full items-center rounded-lg px-3 text-white shadow-2xl',
        hasAction && 'pointer-events-auto',
      )}
    >
      <Toast.Content className="flex w-full items-center">
        <div className="flex min-w-0 items-center gap-2">
          <ToastIcon variant={variant} />
          <Toast.Title render={<p />} className="truncate text-sm font-semibold text-white" />
        </div>
        {hasAction && (
          <Toast.Action
            render={
              <Button className="bg-toast-cancel-surface hover:bg-toast-cancel-surface ml-auto h-6 shrink-0 px-2 text-xs font-semibold text-white" />
            }
          />
        )}
      </Toast.Content>
    </Toast.Root>
  );
}
