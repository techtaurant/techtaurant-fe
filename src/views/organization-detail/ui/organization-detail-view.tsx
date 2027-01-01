'use client';

import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

import {
  getOrganizationQueryKey,
  getOrganizationViewerQueryKey,
  useGetMyOrganizationInvites,
  useGetOrganization,
} from '@/entities/organization';
import { OrganizationInviteBanner } from '@/features/organization-invite';
import { LoadErrorState } from '@/shared/ui/load-error-state';
import { PageColumn } from '@/shared/ui/page-column';
import { OrganizationDetailSkeleton } from '@/views/organization-detail/ui/organization-detail-skeleton';
import { OrganizationHeader } from '@/views/organization-detail/ui/organization-header';
import { OrganizationTabs } from '@/views/organization-detail/ui/organization-tabs';
import { useOrganizationViewer } from '@/widgets/app-shell';

const LOAD_ERROR_TITLE = '조직을 불러오지 못했어요.';

type Props = {
  organizationId: string;
};

export function OrganizationDetailView({ organizationId }: Props) {
  const { data: organization, isPending, refetch } = useGetOrganization(organizationId);

  const client = useQueryClient();
  const { viewerId, hasCheckedLogin, isChangingViewer, isCheckingLogin, isViewerUnknown } = useOrganizationViewer();
  const { data: previousViewer } = useQuery<string | null>({
    queryKey: getOrganizationViewerQueryKey(organizationId),
    queryFn: skipToken,
  });
  const viewerChanged = previousViewer !== undefined && viewerId !== undefined && previousViewer !== viewerId;
  const checkingViewer = isCheckingLogin && organization?.viewerRole === 'ADMIN';
  const canManage = !isViewerUnknown && !checkingViewer && viewerId && organization?.viewerRole === 'ADMIN';

  const invites = useGetMyOrganizationInvites(isViewerUnknown ? null : (viewerId ?? null));
  const pending = invites.isSuccess && invites.data.find((item) => item.organizationId === organizationId);
  const invite = !organization?.viewerRole && pending;
  const isLoadingInvites = !organization?.viewerRole && (!hasCheckedLogin || (!!viewerId && !invites.isFetched));
  // 401로 로그아웃이 확인된 뒤 재조회가 실패해도 비회원 행동은 유지한다.
  const viewerUnknown = isViewerUnknown && previousViewer !== null;
  const headerState = { viewerUnknown, hasInvite: !!invite, isLoadingInvites };
  const column = useRef<HTMLDivElement>(null);
  const focusedInvite = useRef(false);

  useEffect(() => {
    if (invite || !focusedInvite.current) return;
    focusedInvite.current = false;
    if (document.activeElement === document.body) {
      column.current
        ?.querySelector<HTMLButtonElement>('[data-organization-actions] button:enabled')
        ?.focus({ preventScroll: true });
    }
  }, [invite]);

  useEffect(() => {
    if (isViewerUnknown || !hasCheckedLogin || viewerId === undefined || previousViewer === viewerId) return;
    if (viewerChanged) {
      void client.resetQueries({ queryKey: getOrganizationQueryKey(organizationId), exact: true });
    }
    client.setQueryData(getOrganizationViewerQueryKey(organizationId), viewerId);
  }, [client, organizationId, viewerId, hasCheckedLogin, isViewerUnknown, previousViewer, viewerChanged]);

  // 효과가 실행되기 전에 이전 관리자 역할로 탭이 열리면 새 계정으로 목록 조회가 나간다.
  if (viewerChanged || (checkingViewer && previousViewer !== undefined)) return <OrganizationDetailSkeleton />;
  if (!organization && !isPending) return <LoadErrorState title={LOAD_ERROR_TITLE} onRetry={refetch} />;

  return (
    <div className="@container">
      <PageColumn ref={column} inset="none">
        {organization ? (
          <OrganizationHeader organization={organization} {...headerState} />
        ) : (
          <OrganizationDetailSkeleton />
        )}
        {organization && invite && (
          <div
            onFocusCapture={() => {
              focusedInvite.current = true;
            }}
            onBlurCapture={() => {
              if (document.hasFocus()) focusedInvite.current = false;
            }}
          >
            <OrganizationInviteBanner invite={invite} />
          </div>
        )}
        {!isChangingViewer && (
          <OrganizationTabs
            organizationId={organizationId}
            isOrganizationPending={!organization}
            adminOrganization={canManage ? organization : undefined}
          />
        )}
      </PageColumn>
    </div>
  );
}
