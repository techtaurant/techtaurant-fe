'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

import { getOrganizationQueryKey, useGetMyOrganizationInvites, useGetOrganization } from '@/entities/organization';
import { useGetMe } from '@/entities/user';
import { OrganizationInviteBanner } from '@/features/organization-invite';
import { ApiError } from '@/shared/api/api-error';
import { LoadErrorState } from '@/shared/ui/load-error-state';
import { PageColumn } from '@/shared/ui/page-column';
import { OrganizationDetailSkeleton } from '@/views/organization-detail/ui/organization-detail-skeleton';
import { OrganizationHeader } from '@/views/organization-detail/ui/organization-header';
import { OrganizationPostList } from '@/views/organization-detail/ui/organization-post-list';

const LOAD_ERROR_TITLE = '조직을 불러오지 못했어요.';

type Props = {
  organizationId: string;
};

export function OrganizationDetailView({ organizationId }: Props) {
  const { data: organization, isPending, refetch } = useGetOrganization(organizationId);

  const client = useQueryClient();
  const { data: me, error, isFetched: hasCheckedLogin } = useGetMe();
  const viewerId = error instanceof ApiError && error.httpStatus === 401 ? null : (me?.id ?? null);
  const previousViewerId = useRef<string | null | undefined>(undefined);

  const invites = useGetMyOrganizationInvites(viewerId);
  const pending = invites.isSuccess && invites.data.find((item) => item.organizationId === organizationId);
  const invite = !organization?.viewerRole && pending;
  const isLoadingInvites = !organization?.viewerRole && (!hasCheckedLogin || (!!viewerId && !invites.isFetched));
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

  // 조직 조회 키에는 계정이 없어 이전 계정의 역할과 가입 요청까지 남는다.
  useEffect(() => {
    if (!hasCheckedLogin) return;
    if (previousViewerId.current !== undefined && previousViewerId.current !== viewerId) {
      void client.resetQueries({ queryKey: getOrganizationQueryKey(organizationId) });
    }
    previousViewerId.current = viewerId;
  }, [client, organizationId, viewerId, hasCheckedLogin]);

  if (!organization && !isPending) return <LoadErrorState title={LOAD_ERROR_TITLE} onRetry={refetch} />;

  return (
    <div className="@container">
      <PageColumn ref={column} inset="none">
        {organization ? (
          <OrganizationHeader organization={organization} hasInvite={!!invite} isLoadingInvites={isLoadingInvites} />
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
        {organization && <OrganizationPostList organizationId={organizationId} />}
      </PageColumn>
    </div>
  );
}
