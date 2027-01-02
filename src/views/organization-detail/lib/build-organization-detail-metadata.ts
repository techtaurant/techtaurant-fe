import type { Metadata } from 'next';

import { CATEGORY_SEARCH_PARAM } from '@/entities/category';
import type { OrganizationResponse } from '@/shared/api/generated';
import { getOrganizationPath } from '@/shared/config/navigation';
import type { SearchParamsLike } from '@/shared/lib/search-params';
import { getSearchParamValue } from '@/shared/lib/search-params';
import { parseOrganizationTab } from '@/views/organization-detail/lib/parse-organization-tab';

const HIDDEN_ORGANIZATION_METADATA: Metadata = {
  title: '조직',
  robots: { index: false, follow: false },
};

export const buildOrganizationDetailMetadata = (
  organization: OrganizationResponse | undefined,
  searchParams: SearchParamsLike,
): Metadata => {
  if (!organization) return HIDDEN_ORGANIZATION_METADATA;

  const isFiltered =
    parseOrganizationTab(searchParams) !== 'posts' || Boolean(getSearchParamValue(searchParams, CATEGORY_SEARCH_PARAM));

  return {
    title: organization.name,
    // 소개가 없을 때 빈 값을 넣으면 설명 태그가 사라진다. 키를 빼서 사이트 기본 설명을 물려받는다.
    ...(organization.description && { description: organization.description }),
    alternates: { canonical: getOrganizationPath(organization.id) },
    ...(isFiltered && { robots: { index: false, follow: true } }),
  };
};
