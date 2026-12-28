import * as React from 'react';

import { cn } from '@/shared/lib/cn';

// 말풍선 대신 행으로 그린다. 아바타 열은 아바타 아래로 세로 연결선을 늘일 수 있게 행 높이만큼 늘어나고,
// 행 사이 간격은 내용 아래 여백(pb-3)으로 만들어 연결선이 끊기지 않는다.

function MessageGroup({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="message-group" className={cn('flex min-w-0 flex-col', className)} {...props} />;
}

function Message({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div data-slot="message" className={cn('group/message relative flex w-full min-w-0 gap-3', className)} {...props} />
  );
}

function MessageAvatar({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="message-avatar"
      className={cn('flex w-fit min-w-9 shrink-0 flex-col items-center gap-1 self-stretch', className)}
      {...props}
    />
  );
}

function MessageContent({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="message-content"
      className={cn('flex w-full min-w-0 flex-col gap-2 pb-3 wrap-break-word', className)}
      {...props}
    />
  );
}

function MessageHeader({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="message-header"
      className={cn('flex max-w-full min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5', className)}
      {...props}
    />
  );
}

function MessageFooter({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="message-footer"
      className={cn('-ml-2.5 flex max-w-full min-w-0 items-center gap-1', className)}
      {...props}
    />
  );
}

export { Message, MessageAvatar, MessageContent, MessageFooter, MessageGroup, MessageHeader };
