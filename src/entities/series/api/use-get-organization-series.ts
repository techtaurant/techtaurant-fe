import { getGetOrganizationSeriesApiQueryKey, useGetOrganizationSeriesApi } from '@/shared/api/generated';

export const getOrganizationSeriesQueryKey = (organizationId: string) => {
  return getGetOrganizationSeriesApiQueryKey(organizationId);
};

export const useGetOrganizationSeries = (organizationId: string) => {
  return useGetOrganizationSeriesApi(organizationId, {
    query: {
      queryKey: getOrganizationSeriesQueryKey(organizationId),
      select: (response) => response.data ?? [],
    },
  });
};
