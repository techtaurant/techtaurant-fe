'use client';

import { useGetOrganization } from '@/entities/organization';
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

  if (!organization && !isPending) return <LoadErrorState title={LOAD_ERROR_TITLE} onRetry={refetch} />;

  return (
    <div className="@container">
      <PageColumn inset="none">
        {organization ? <OrganizationHeader organization={organization} /> : <OrganizationDetailSkeleton />}
      </PageColumn>
    </div>
  );
}
