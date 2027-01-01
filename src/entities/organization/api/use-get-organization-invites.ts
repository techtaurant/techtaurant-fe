import { useQuery, useQueryClient } from '@tanstack/react-query';

import { getOrganizationQueryKey } from '@/entities/organization/api/use-get-organization';
import { ApiError } from '@/shared/api/api-error';
import { getGetPendingInvitesApiQueryKey, getPendingInvitesApi } from '@/shared/api/generated';
import { refetchWithNewRequest } from '@/shared/api/refetch-with-new-request';

export const getOrganizationInvitesQueryKey = getGetPendingInvitesApiQueryKey;

export function useGetOrganizationInvites(id: string, viewerId: string) {
  const client = useQueryClient();
  return useQuery({
    queryKey: [...getOrganizationInvitesQueryKey(id), viewerId],
    enabled: !!viewerId,
    gcTime: 0,
    staleTime: 0,
    queryFn: async ({ signal }) => {
      try {
        const { data } = await getPendingInvitesApi(id, { signal });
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
