import type { SearchParamsLike } from '@/shared/lib/search-params';
import { getSearchParamValue } from '@/shared/lib/search-params';

const ORGANIZATION_TABS = ['posts', 'series', 'members', 'requests'] as const;

type OrganizationTab = (typeof ORGANIZATION_TABS)[number];

export const parseOrganizationTab = (searchParams: SearchParamsLike): OrganizationTab => {
  const tabValue = getSearchParamValue(searchParams, 'tab');
  return ORGANIZATION_TABS.find((tab) => tab === tabValue) ?? 'posts';
};
