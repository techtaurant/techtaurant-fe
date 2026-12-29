'use client';

import { ArrowBigDown, ArrowBigUp, type LucideIcon } from 'lucide-react';
import { useId, useState } from 'react';

import { POST_LIKE_STATUS, type PostLikeStatus } from '@/entities/post-detail';
import { usePostDetailInteractions } from '@/features/post-detail-interactions/model/use-post-detail-interactions';
import { cn } from '@/shared/lib/cn';
import { Toggle } from '@/shared/ui/toggle';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip';

type Props = {
  postId: string;
  likeStatus: PostLikeStatus;
  likeCount: number;
};

export function PostVoteControl({ postId, likeStatus, likeCount }: Props) {
  const scoreId = useId();
  const { isLikePending, toggleDislike, toggleLike } = usePostDetailInteractions({ likeStatus, postId });

  // 요청이 가는 동안 버튼을 끄면 키보드 포커스가 사라지므로, 끄지 않고 누른 것만 받지 않는다.
  const handleLikePress = () => {
    if (!isLikePending) toggleLike();
  };
  const handleDislikePress = () => {
    if (!isLikePending) toggleDislike();
  };

  return (
    <div role="group" aria-label="추천" className="flex items-center">
      <VoteToggle
        label="추천"
        icon={ArrowBigUp}
        isPressed={likeStatus === POST_LIKE_STATUS.LIKE}
        scoreId={scoreId}
        onPress={handleLikePress}
      />
      <span id={scoreId} data-testid="vote-score" className="text-meta text-muted-foreground min-w-4 text-center">
        {likeCount}
      </span>
      <VoteToggle
        label="비추천"
        icon={ArrowBigDown}
        isPressed={likeStatus === POST_LIKE_STATUS.DISLIKE}
        scoreId={scoreId}
        onPress={handleDislikePress}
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
  // 누를 때마다 아이콘을 새로 그려 움직임을 처음부터 다시 튼다. 처음 그릴 때는 움직이지 않는다.
  const [pressCount, setPressCount] = useState(0);

  const handlePressedChange = () => {
    setPressCount((previousPressCount) => previousPressCount + 1);
    onPress();
  };

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Toggle
            variant="action"
            size="action"
            aria-label={label}
            aria-describedby={scoreId}
            pressed={isPressed}
            onPressedChange={handlePressedChange}
          />
        }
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
