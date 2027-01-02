import { dehydrate, HydrationBoundary, QueryClient } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';

import { fetchOrganization } from '@/entities/organization';
import { LoginRequired } from '@/features/auth';
import { isUuid } from '@/shared/lib/is-uuid';
import { OrganizationEditView } from '@/views/organization-edit';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: '조직 수정', robots: { index: false, follow: false } };

export default async function Page({ params }: { params: Promise<{ orgId: string }> }) {
  const { orgId } = await params;
  if (!isUuid(orgId)) notFound();

  const queryClient = new QueryClient();
  await fetchOrganization(queryClient, {
    organizationId: orgId,
    options: { cache: 'no-store', cookieHeader: (await cookies()).toString() },
  });

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <LoginRequired>
        <OrganizationEditView organizationId={orgId} />
      </LoginRequired>
    </HydrationBoundary>
  );
}
