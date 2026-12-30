'use client';

import { useEffect, useId, useRef } from 'react';

import { getOrganizationRelation } from '@/entities/organization';
import { OrganizationFollowButton } from '@/features/organization-follow';
import { CancelJoinRequestButton, JoinRequestButton } from '@/features/organization-join-request';
import type { OrganizationResponse } from '@/shared/api/generated';
import { formatAbsoluteTime } from '@/shared/lib/format-date';
import { Button } from '@/shared/ui/button';

const INVITE_ONLY_REASON = '초대받은 사람만 들어올 수 있는 조직이에요.';
const REQUEST_NOTICE = '가입을 요청했어요. 관리자가 승인하면 알려 드려요.';

type Props = {
  organization: OrganizationResponse;
};

export function OrganizationRelationActions({ organization }: Props) {
  const { id, name, isFollowing, viewerJoinRequestedAt } = organization;
  const relation = getOrganizationRelation(organization);
  const descriptionId = useId();
  const actions = useRef<HTMLDivElement>(null);
  const focused = useRef<Element | null>(null);

  // 요청에 응답하는 동안 사용자가 다른 곳으로 옮긴 포커스는 그대로 둔다.
  useEffect(() => {
    if (focused.current && !focused.current.isConnected && document.activeElement === document.body) {
      actions.current?.querySelector<HTMLButtonElement>('button:enabled')?.focus();
    }
  }, [relation]);

  return (
    <div className="flex flex-col gap-2 pt-2">
      <div
        ref={actions}
        className="grid auto-cols-fr grid-flow-col gap-2"
        onFocusCapture={(event) => {
          focused.current = event.target;
        }}
      >
        {relation === 'can-request' && <JoinRequestButton organizationId={id} organizationName={name} />}
        {relation === 'join-requested' && <CancelJoinRequestButton organizationId={id} descriptionId={descriptionId} />}
        {relation === 'invite-only' && (
          <Button variant="outline" disabled aria-describedby={descriptionId}>
            초대로만 가입
          </Button>
        )}
        <OrganizationFollowButton organizationId={id} organizationName={name} isFollowing={isFollowing} />
      </div>
      {relation === 'join-requested' && (
        <p id={descriptionId} className="text-muted-foreground text-sm break-keep">
          {viewerJoinRequestedAt && (
            <time dateTime={viewerJoinRequestedAt} suppressHydrationWarning>
              {formatAbsoluteTime(viewerJoinRequestedAt)}에{' '}
            </time>
          )}
          {REQUEST_NOTICE}
        </p>
      )}
      {relation === 'invite-only' && (
        <p id={descriptionId} className="text-muted-foreground text-sm break-keep">
          {INVITE_ONLY_REASON}
        </p>
      )}
    </div>
  );
}
