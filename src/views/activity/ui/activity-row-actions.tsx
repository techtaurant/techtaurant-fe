'use client';

import { type ReactNode, useState } from 'react';

import { useUserFollow } from '@/features/user-follow';
import type { NotificationListItemResponse } from '@/shared/api/generated';
import { Button } from '@/shared/ui/button';
import { ItemActions } from '@/shared/ui/item';
import { Skeleton } from '@/shared/ui/skeleton';
import { Spinner } from '@/shared/ui/spinner';
import { toast } from '@/shared/ui/toast';

const FOLLOW_BACK = '맞팔로우';
const FOLLOWED = '맞팔로우함';
const LOADING = '팔로잉 목록을 불러오는 중';
const LOAD_FAILED = '팔로잉 목록을 불러오지 못했어요.';
const FOLLOW_FAILED = '맞팔로우하지 못했어요. 잠시 후 다시 시도해 주세요.';

// 행 전체를 덮는 링크보다 위에서 테두리 안쪽 30px에 위아래 8px씩 더한다.
const ROW_ACTION_CLASS = 'relative z-10 h-8 md:h-8 after:absolute after:inset-x-0 after:-inset-y-2';

type Props = {
  actor: NonNullable<NotificationListItemResponse['actor']>;
  notification: NotificationListItemResponse;
};

export function ActivityRowActions({ actor, notification }: Props) {
  if (notification.type === 'FOLLOW') return <FollowBackAction actor={actor} />;

  return null;
}

function FollowBackAction({ actor }: Pick<Props, 'actor'>) {
  const [shouldFocus, setShouldFocus] = useState(false);
  const { isFollowingPending, isFollowingLoadError, refetchFollowings, isFollowing, isUpdating, toggleFollow } =
    useUserFollow({
      userId: actor.id,
      onSuccess: () => toast.success(`${actor.name} 님을 맞팔로우했어요`),
      onError: () => {
        setShouldFocus(false);
        toast.error(FOLLOW_FAILED);
      },
    });

  if (isFollowingPending) {
    return (
      <PlacedRowActions>
        <Skeleton role="status" aria-label={LOADING} className="h-8 w-21" />
      </PlacedRowActions>
    );
  }

  if (isFollowingLoadError) {
    return (
      <PlacedRowActions>
        <span className="text-muted-foreground text-sm break-keep">{LOAD_FAILED}</span>
        <Button variant="outline" className={ROW_ACTION_CLASS} onClick={() => void refetchFollowings()}>
          다시 시도
        </Button>
      </PlacedRowActions>
    );
  }

  if (isFollowing) return <RowActionResult text={FOLLOWED} shouldFocus={shouldFocus} />;

  const followBack = () => {
    // 성공 콜백보다 먼저 같은 사람의 모든 행이 바뀔 수 있어 누른 행에 미리 표시한다.
    if (toggleFollow()) setShouldFocus(true);
  };

  return (
    <PlacedRowActions>
      <Button
        variant="outline"
        aria-label={`${actor.name} 님 ${FOLLOW_BACK}`}
        aria-busy={isUpdating}
        className={ROW_ACTION_CLASS}
        disabled={isUpdating}
        focusableWhenDisabled
        onClick={followBack}
      >
        <span className={isUpdating ? 'invisible' : undefined}>{FOLLOW_BACK}</span>
        {isUpdating && <Spinner aria-hidden className="absolute" />}
      </Button>
    </PlacedRowActions>
  );
}

const focusResult = (element: HTMLSpanElement | null) => element?.focus();

function RowActionResult({ text, shouldFocus }: { text: string; shouldFocus: boolean }) {
  return (
    <PlacedRowActions>
      <span
        ref={shouldFocus ? focusResult : undefined}
        tabIndex={shouldFocus ? -1 : undefined}
        data-testid="activity-action-result"
        className="text-muted-foreground text-sm font-bold outline-none"
      >
        {text}
      </span>
    </PlacedRowActions>
  );
}

function PlacedRowActions({ children }: { children: ReactNode }) {
  return (
    <div className="basis-full pl-17 md:basis-auto md:pl-0">
      <ItemActions>{children}</ItemActions>
    </div>
  );
}
