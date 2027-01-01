import { dehydrate, QueryClient } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';

import { CATEGORY_SEARCH_PARAM, prefetchSearchOrganizationCategories } from '@/entities/category';
import { fetchOrganization } from '@/entities/organization';
import { prefetchGetOrganizationPostList } from '@/entities/post-list';
import { ApiError } from '@/shared/api/api-error';
import { getMeApi, getOrganizationApi } from '@/shared/api/generated';
import { isUuid } from '@/shared/lib/is-uuid';
import { getSearchParamValue } from '@/shared/lib/search-params';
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

  const organizationSearchParams = await searchParams;
  const isPostsTab = parseOrganizationTab(organizationSearchParams) !== 'series';
  const isCategorySelected = Boolean(getSearchParamValue(organizationSearchParams, CATEGORY_SEARCH_PARAM));
  const queryClient = new QueryClient();
  const cookieHeader = (await cookies()).toString();
  const organizationRequest = { organizationId: orgId, options: { cache: 'no-store', cookieHeader } as const };

  const [viewerId] = await Promise.all([
    getMeApi(organizationRequest.options)
      .then(({ data }) => data?.id)
      .catch((error: unknown) => (error instanceof ApiError && error.httpStatus === 401 ? null : undefined)),
    fetchOrganization(queryClient, organizationRequest),
    isPostsTab && prefetchSearchOrganizationCategories(queryClient, organizationRequest),
    // 고른 카테고리의 id는 카테고리 목록이 와야 안다. 글의 첫 쪽은 브라우저가 그 id로 읽는다.
    isPostsTab && !isCategorySelected && prefetchGetOrganizationPostList(queryClient, organizationRequest),
  ]);

  return (
    <OrganizationHydrationBoundary serverViewerId={viewerId} state={dehydrate(queryClient)}>
      <OrganizationDetailView organizationId={orgId} />
    </OrganizationHydrationBoundary>
  );
}
