import * as React from 'react';

import { cn } from '@/shared/lib/cn';

function Card({ className, size = 'default', ...props }: React.ComponentProps<'div'> & { size?: 'default' | 'sm' }) {
  return (
    <div
      data-slot="card"
      data-size={size}
      className={cn(
        'group/card rounded-card bg-card text-card-foreground ring-foreground/10 card-spacing *:[img:first-child]:rounded-t-card *:[img:last-child]:rounded-b-card flex flex-col gap-(--card-spacing) overflow-hidden py-(--card-spacing) text-sm ring-1 has-data-[slot=card-footer]:pb-0 has-[>img:first-child]:pt-0 data-[size=sm]:has-data-[slot=card-footer]:pb-0',
        className,
      )}
      {...props}
    />
  );
}

function CardHeader({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="card-header"
      className={cn(
        'group/card-header rounded-t-card has-data-[slot=card-action]:grid-cols-body-action has-data-[slot=card-description]:grid-rows-title-description @container/card-header grid auto-rows-min items-start gap-1 px-(--card-spacing) [.border-b]:pb-(--card-spacing)',
        className,
      )}
      {...props}
    />
  );
}

function CardTitle({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="card-title"
      className={cn('font-heading text-base/snug font-medium group-data-[size=sm]/card:text-sm/snug', className)}
      {...props}
    />
  );
}

function CardDescription({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="card-description" className={cn('text-muted-foreground text-sm', className)} {...props} />;
}

function CardAction({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="card-action"
      className={cn('col-start-2 row-span-2 row-start-1 self-start justify-self-end', className)}
      {...props}
    />
  );
}

const cardContentStack = {
  tight: 'flex flex-col gap-1',
  normal: 'flex flex-col gap-3',
  relaxed: 'flex flex-col gap-6',
  wide: 'flex flex-col gap-8',
};

function CardContent({
  className,
  stack,
  ...props
}: React.ComponentProps<'div'> & { stack?: keyof typeof cardContentStack }) {
  return (
    <div
      data-slot="card-content"
      className={cn('px-(--card-spacing)', stack && cardContentStack[stack], className)}
      {...props}
    />
  );
}

function CardFooter({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="card-footer"
      className={cn('rounded-b-card bg-muted/50 flex items-center border-t p-(--card-spacing)', className)}
      {...props}
    />
  );
}

export { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle };
