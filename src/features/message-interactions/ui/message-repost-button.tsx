'use client';

import { Repeat2 } from 'lucide-react';
import { useId, useState } from 'react';

import type { MessageResponse } from '@/entities/message';
import { useMessageRepost } from '@/features/message-interactions/model/use-message-repost';
import { cn } from '@/shared/lib/cn';
import { Toggle } from '@/shared/ui/toggle';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip';

export function MessageRepostButton({ message }: { message: MessageResponse }) {
  const countId = useId();
  // 누를 때마다 아이콘을 새로 그려 움직임을 처음부터 다시 튼다.
  const [pressCount, setPressCount] = useState(0);
  const { toggleRepost } = useMessageRepost(message);
  const isCountVisible = message.repostCount > 0;

  const handlePressedChange = () => {
    setPressCount((previousPressCount) => previousPressCount + 1);
    toggleRepost();
  };

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Toggle variant="action" size="action" pressed={message.isReposted} onPressedChange={handlePressedChange} />
        }
        aria-label="리포스트"
        aria-describedby={isCountVisible ? countId : undefined}
      >
        <Repeat2
          key={pressCount}
          aria-hidden
          className={cn('size-5', pressCount > 0 && 'motion-safe:animate-action-pop')}
        />
        {isCountVisible && (
          <span id={countId} className="text-meta text-muted-foreground">
            {message.repostCount}
          </span>
        )}
      </TooltipTrigger>
      <TooltipContent>리포스트</TooltipContent>
    </Tooltip>
  );
}
