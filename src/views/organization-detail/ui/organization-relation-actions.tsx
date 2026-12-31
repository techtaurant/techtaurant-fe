'use client';

import { useEffect, useId, useRef } from 'react';

import { getOrganizationRelation, isLastOrganizationAdmin, useGetOrganizationMembers } from '@/entities/organization';
import { useGetMe } from '@/entities/user';
import { OrganizationFollowButton } from '@/features/organization-follow';
import { CancelJoinRequestButton, JoinRequestButton } from '@/features/organization-join-request';
import { LeaveOrganizationButton } from '@/features/organization-member';
import { ApiError } from '@/shared/api/api-error';
import type { OrganizationResponse } from '@/shared/api/generated';
import { formatAbsoluteTime } from '@/shared/lib/format-date';
import { Button } from '@/shared/ui/button';
import { Skeleton } from '@/shared/ui/skeleton';

const INVITE_ONLY_REASON = '초대받은 사람만 들어올 수 있는 조직이에요.';
const LAST_ADMIN_REASON = '마지막 관리자라 조직을 나갈 수 없어요. 다른 멤버가 관리자가 된 뒤에 나갈 수 있어요.';
const REQUEST_NOTICE = '가입을 요청했어요. 관리자가 승인하면 알려 드려요.';

type Props = {
  organization: OrganizationResponse;
  hasInvite?: boolean;
  isLoadingInvites?: boolean;
};

export function OrganizationRelationActions({ organization, hasInvite, isLoadingInvites }: Props) {
  const { id, name, isFollowing, viewerJoinRequestedAt } = organization;
  const { data: me, error } = useGetMe();
  const viewerId = error instanceof ApiError && error.httpStatus === 401 ? undefined : me?.id;
  const isAdmin = organization.viewerRole === 'ADMIN';
  const members = useGetOrganizationMembers(id, isAdmin && !!viewerId);
  const lastAdmin = isAdmin && !!viewerId && members.isSuccess && isLastOrganizationAdmin(members.data, viewerId);
  const relation = isLoadingInvites ? 'loading' : getOrganizationRelation(organization, hasInvite, lastAdmin);
  const descriptionId = useId();
  const actions = useRef<HTMLDivElement>(null);
  const focused = useRef<Element | null>(null);

  useEffect(() => {
    if (focused.current && !focused.current.isConnected && document.activeElement === document.body) {
      actions.current?.querySelector<HTMLButtonElement>('button:enabled')?.focus({ preventScroll: true });
    }
  }, [relation]);

  return (
    <div className="flex flex-col gap-2 pt-2">
      <div
        ref={actions}
        data-organization-actions
        className="grid auto-cols-fr grid-flow-col gap-2"
        onFocusCapture={(event) => {
          focused.current = event.target;
        }}
        onBlurCapture={(event) => {
          // 탭·창을 전환하거나 포털의 대화상자가 닫힐 때도 blur가 오므로 이때는 포커스 기록을 유지한다.
          if (document.hasFocus() && event.currentTarget.contains(event.target)) focused.current = null;
        }}
      >
        {relation === 'loading' && (
          <Skeleton role="status" aria-label="조직 초대를 불러오는 중" className="h-12 md:h-10" />
        )}
        {relation === 'last-admin' && (
          <Button variant="outline" disabled aria-describedby={descriptionId}>
            나가기
          </Button>
        )}
        {relation === 'member' &&
          (viewerId && !(isAdmin && members.isPending) ? (
            <LeaveOrganizationButton key={`${id}:${viewerId}`} organization={organization} userId={viewerId} />
          ) : (
            <Button variant="outline" disabled>
              나가기
            </Button>
          ))}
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
      {relation === 'last-admin' && (
        <p id={descriptionId} className="text-muted-foreground text-sm break-keep">
          {LAST_ADMIN_REASON}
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
