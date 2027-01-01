import { dehydrate, QueryClient } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';

import { fetchOrganization } from '@/entities/organization';
import { prefetchGetOrganizationPostList } from '@/entities/post-list';
import { ApiError } from '@/shared/api/api-error';
import { getMeApi, getOrganizationApi } from '@/shared/api/generated';
import { isUuid } from '@/shared/lib/is-uuid';
import {
  buildOrganizationDetailMetadata,
  OrganizationDetailView,
  OrganizationHydrationBoundary,
  parseOrganizationTab,
} from '@/views/organization-detail';

export const dynamic = 'force-dynamic';

type Props = {
  params: Promise<{ orgId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { orgId } = await params;
  if (!isUuid(orgId)) notFound();

  const organizationSearchParams = await searchParams;

  try {
    const response = await getOrganizationApi(orgId, { cache: 'no-store' });

    return buildOrganizationDetailMetadata(response.data, organizationSearchParams);
  } catch {
    return buildOrganizationDetailMetadata(undefined, organizationSearchParams);
  }
}

export default async function Page({ params, searchParams }: Props) {
  const { orgId } = await params;
  if (!isUuid(orgId)) notFound();

  const isPostsTab = parseOrganizationTab(await searchParams) !== 'series';
  const queryClient = new QueryClient();
  const cookieHeader = (await cookies()).toString();
  const organizationRequest = { organizationId: orgId, options: { cache: 'no-store', cookieHeader } as const };

  const [viewerId] = await Promise.all([
    getMeApi(organizationRequest.options)
      .then(({ data }) => data?.id)
      .catch((error: unknown) => (error instanceof ApiError && error.httpStatus === 401 ? null : undefined)),
    fetchOrganization(queryClient, organizationRequest),
    isPostsTab && prefetchGetOrganizationPostList(queryClient, organizationRequest),
  ]);

  return (
    <OrganizationHydrationBoundary serverViewerId={viewerId} state={dehydrate(queryClient)}>
      <OrganizationDetailView organizationId={orgId} />
    </OrganizationHydrationBoundary>
  );
}
