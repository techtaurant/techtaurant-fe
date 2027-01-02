import { useQuery, useQueryClient } from '@tanstack/react-query';

import { getOrganizationQueryKey } from '@/entities/organization/api/use-get-organization';
import { ApiError } from '@/shared/api/api-error';
import { getGetPendingJoinRequestsApiQueryKey, getPendingJoinRequestsApi } from '@/shared/api/generated';
import { refetchWithNewRequest } from '@/shared/api/refetch-with-new-request';

export const getOrganizationJoinRequestsQueryKey = getGetPendingJoinRequestsApiQueryKey;

export function useGetOrganizationJoinRequests(id: string, viewerId: string | undefined) {
  const client = useQueryClient();
  return useQuery({
    queryKey: [...getOrganizationJoinRequestsQueryKey(id), viewerId],
    enabled: !!viewerId,
    gcTime: 0,
    staleTime: 0,
    queryFn: async ({ signal }) => {
      try {
        const { data } = await getPendingJoinRequestsApi(id, { signal });
        return data ?? [];
      } catch (error) {
        if (error instanceof ApiError && error.httpStatus === 401) return null;
        if (error instanceof ApiError && error.httpStatus === 403 && error.customStatusCode === 9003) {
          void refetchWithNewRequest(client, getOrganizationQueryKey(id));
          return null;
        }
        throw error;
      }
    },
  });
}
