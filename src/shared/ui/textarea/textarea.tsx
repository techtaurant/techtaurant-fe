import * as React from 'react';

import { cn } from '@/shared/lib/cn';

const groupControlClass =
  'flex-1 resize-none rounded-none border-0 bg-transparent shadow-none ring-0 focus-visible:ring-0 disabled:bg-transparent aria-invalid:ring-0 dark:bg-transparent dark:disabled:bg-transparent';

const textareaVariantClasses = {
  default: '',
  'group-control': groupControlClass,
  // 한 줄 44px에서 시작해 내용만큼 자라고, 160px을 넘으면 안에서 스크롤한다.
  composer: cn(groupControlClass, 'max-h-40 min-h-11 overflow-y-auto px-1 py-2.5'),
};

function Textarea({
  className,
  variant = 'default',
  ...props
}: React.ComponentProps<'textarea'> & { variant?: keyof typeof textareaVariantClasses }) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        'border-input placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 disabled:bg-input/50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:bg-input/30 dark:disabled:bg-input/80 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 flex field-sizing-content min-h-16 w-full rounded-lg border bg-transparent px-2.5 py-2 text-base transition-colors outline-none focus-visible:ring-3 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:ring-3 md:text-sm',
        textareaVariantClasses[variant],
        className,
      )}
      {...props}
    />
  );
}

export { Textarea };
