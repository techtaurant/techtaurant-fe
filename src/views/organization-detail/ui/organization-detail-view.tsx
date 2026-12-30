'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

import { getOrganizationQueryKey, useGetOrganization } from '@/entities/organization';
import { useGetMe } from '@/entities/user';
import { ApiError } from '@/shared/api/api-error';
import { LoadErrorState } from '@/shared/ui/load-error-state';
import { PageColumn } from '@/shared/ui/page-column';
import { OrganizationDetailSkeleton } from '@/views/organization-detail/ui/organization-detail-skeleton';
import { OrganizationHeader } from '@/views/organization-detail/ui/organization-header';

const LOAD_ERROR_TITLE = '조직을 불러오지 못했어요.';

type Props = {
  organizationId: string;
};

export function OrganizationDetailView({ organizationId }: Props) {
  const { data: organization, isPending, refetch } = useGetOrganization(organizationId);

  const client = useQueryClient();
  const { data: me, error, isPending: isCheckingLogin } = useGetMe();
  const viewerId = error instanceof ApiError && error.httpStatus === 401 ? null : (me?.id ?? null);
  const previousViewerId = useRef<string | null | undefined>(undefined);

  // 조직 조회 키에는 계정이 없어 이전 계정의 역할과 가입 요청까지 남는다.
  useEffect(() => {
    if (isCheckingLogin) return;
    if (previousViewerId.current !== undefined && previousViewerId.current !== viewerId) {
      void client.resetQueries({ queryKey: getOrganizationQueryKey(organizationId) });
    }
    previousViewerId.current = viewerId;
  }, [client, organizationId, viewerId, isCheckingLogin]);

  if (!organization && !isPending) return <LoadErrorState title={LOAD_ERROR_TITLE} onRetry={refetch} />;

  return (
    <div className="@container">
      <PageColumn inset="none">
        {organization ? <OrganizationHeader organization={organization} /> : <OrganizationDetailSkeleton />}
      </PageColumn>
    </div>
  );
}
