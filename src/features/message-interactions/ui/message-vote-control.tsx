'use client';

import { ArrowBigDown, ArrowBigUp, type LucideIcon } from 'lucide-react';
import { useId, useState } from 'react';

import { MESSAGE_LIKE_STATUS, type MessageResponse } from '@/entities/message';
import { useMessageReaction } from '@/features/message-interactions/model/use-message-reaction';
import { cn } from '@/shared/lib/cn';
import { Toggle } from '@/shared/ui/toggle';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip';

export function MessageVoteControl({ message }: { message: MessageResponse }) {
  const scoreId = useId();
  const { reactToMessage } = useMessageReaction(message);

  return (
    <div role="group" aria-label="추천" className="flex items-center">
      <VoteToggle
        label="추천"
        icon={ArrowBigUp}
        isPressed={message.likeStatus === MESSAGE_LIKE_STATUS.LIKE}
        scoreId={scoreId}
        onPress={() => reactToMessage(MESSAGE_LIKE_STATUS.LIKE)}
      />
      <span id={scoreId} data-testid="vote-score" className="text-meta text-muted-foreground min-w-4 text-center">
        {message.likeCount}
      </span>
      <VoteToggle
        label="비추천"
        icon={ArrowBigDown}
        isPressed={message.likeStatus === MESSAGE_LIKE_STATUS.DISLIKE}
        scoreId={scoreId}
        onPress={() => reactToMessage(MESSAGE_LIKE_STATUS.DISLIKE)}
      />
    </div>
  );
}

type VoteToggleProps = {
  label: string;
  icon: LucideIcon;
  isPressed: boolean;
  scoreId: string;
  onPress: () => void;
};

function VoteToggle({ label, icon: VoteIcon, isPressed, scoreId, onPress }: VoteToggleProps) {
  // 누를 때마다 아이콘을 새로 그려 움직임을 처음부터 다시 튼다.
  const [pressCount, setPressCount] = useState(0);

  const handlePressedChange = () => {
    setPressCount((previousPressCount) => previousPressCount + 1);
    onPress();
  };

  return (
    <Tooltip>
      <TooltipTrigger
        render={<Toggle variant="action" size="action" pressed={isPressed} onPressedChange={handlePressedChange} />}
        aria-label={label}
        aria-describedby={scoreId}
      >
        <VoteIcon
          key={pressCount}
          aria-hidden
          className={cn(
            'size-5 group-aria-pressed/toggle:fill-current',
            pressCount > 0 && 'motion-safe:animate-action-pop',
          )}
        />
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
