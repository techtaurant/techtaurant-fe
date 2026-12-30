'use client';

import { type ReactNode, type Ref, useLayoutEffect, useRef, useState } from 'react';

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
  const actionsRef = useRef<HTMLDivElement>(null);
  const [shouldFocus, setShouldFocus] = useState(false);
  const follow = useUserFollow({
    userId: actor.id,
    onSuccess: () => toast.success(`${actor.name} 님을 맞팔로우했어요`),
    onError: () => {
      setShouldFocus(false);
      toast.error(FOLLOW_FAILED);
    },
  });

  const retry = () => {
    // 버튼이 사라져도 같은 자리에 초점을 두면 빈 곳을 눌러 떠난 경우와 구분할 수 있다.
    actionsRef.current?.focus({ preventScroll: true });
    void follow.refetchFollowings();
  };

  useLayoutEffect(() => {
    const actions = actionsRef.current;
    if (!actions || document.activeElement !== actions) return;
    if (follow.isFollowingPending || follow.isFollowMutationPending) return;
    actions.querySelector<HTMLElement>('button, [tabindex="-1"]')?.focus({ preventScroll: true });
  });

  const followBack = () => {
    // 성공 콜백보다 먼저 같은 사람의 모든 행이 바뀔 수 있어 누른 행에 미리 표시한다.
    if (follow.toggleFollow()) {
      actionsRef.current?.focus({ preventScroll: true });
      setShouldFocus(true);
    }
  };

  let action: ReactNode;
  if (follow.isFollowingPending) {
    action = <Skeleton role="status" aria-label={LOADING} className="h-8 w-21" />;
  } else if (follow.isFollowingLoadError) {
    action = (
      <>
        <span className="text-muted-foreground text-sm break-keep">{LOAD_FAILED}</span>
        <Button ref={preserveActionFocus} variant="outline" className={ROW_ACTION_CLASS} onClick={retry}>
          다시 시도
        </Button>
      </>
    );
  } else if (follow.isFollowing) {
    action = <RowActionResult text={FOLLOWED} shouldFocus={shouldFocus} />;
  } else {
    action = (
      <Button
        ref={preserveActionFocus}
        variant="outline"
        aria-label={`${actor.name} 님 ${FOLLOW_BACK}`}
        aria-busy={follow.isFollowMutationPending || undefined}
        className={ROW_ACTION_CLASS}
        disabled={follow.isUpdating}
        focusableWhenDisabled
        onClick={followBack}
      >
        <span className={follow.isFollowMutationPending ? 'invisible' : undefined}>{FOLLOW_BACK}</span>
        {follow.isFollowMutationPending && <Spinner aria-hidden className="absolute" />}
      </Button>
    );
  }

  return <PlacedRowActions ref={actionsRef}>{action}</PlacedRowActions>;
}

const focusResult = (element: HTMLElement | null) => {
  if (element?.parentElement === document.activeElement) element.focus({ preventScroll: true });
};

// 맞팔로우 성공이나 자동 재조회로 버튼이 사라지기 전에 초점을 같은 행에 남긴다.
function preserveActionFocus(button: HTMLElement | null) {
  focusResult(button);
  return () => {
    if (button && document.activeElement === button) button.parentElement?.focus({ preventScroll: true });
  };
}

function RowActionResult({ text, shouldFocus }: { text: string; shouldFocus: boolean }) {
  return (
    <span
      ref={shouldFocus ? focusResult : undefined}
      tabIndex={-1}
      data-testid="activity-action-result"
      className="text-muted-foreground text-sm font-bold outline-none"
    >
      {text}
    </span>
  );
}

function PlacedRowActions({ children, ref }: { children: ReactNode; ref: Ref<HTMLDivElement> }) {
  return (
    <div className="basis-full pl-17 md:basis-auto md:pl-0">
      <ItemActions ref={ref} tabIndex={-1}>
        {children}
      </ItemActions>
    </div>
  );
}
