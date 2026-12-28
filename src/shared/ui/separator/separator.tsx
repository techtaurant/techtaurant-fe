'use client';

import { Separator as SeparatorPrimitive } from '@base-ui/react/separator';

import { cn } from '@/shared/lib/cn';

function Separator({
  className,
  orientation = 'horizontal',
  variant = 'default',
  ...props
}: SeparatorPrimitive.Props & { variant?: 'default' | 'sidebar' }) {
  return (
    <SeparatorPrimitive
      data-slot="separator"
      orientation={orientation}
      className={cn(
        'shrink-0 data-horizontal:h-px data-horizontal:w-full data-vertical:w-px data-vertical:self-stretch',
        variant === 'sidebar' ? 'bg-sidebar-border' : 'bg-border',
        className,
      )}
      {...props}
    />
  );
}

export { Separator };
