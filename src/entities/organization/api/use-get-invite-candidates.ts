import { useQuery, useQueryClient } from '@tanstack/react-query';

import { getOrganizationQueryKey } from '@/entities/organization/api/use-get-organization';
import { ApiError } from '@/shared/api/api-error';
import { getGetInviteCandidatesApiQueryKey, getInviteCandidatesApi } from '@/shared/api/generated';
import { refetchWithNewRequest } from '@/shared/api/refetch-with-new-request';

export const getInviteCandidatesQueryKey = getGetInviteCandidatesApiQueryKey;

export function useGetInviteCandidates(organizationId: string, viewerId: string, keyword: string) {
  const client = useQueryClient();
  return useQuery({
    queryKey: [...getInviteCandidatesQueryKey(organizationId, { keyword }), viewerId],
    enabled: !!keyword,
    staleTime: 0,
    gcTime: 0,
    queryFn: async ({ signal }) => {
      try {
        const { data } = await getInviteCandidatesApi(organizationId, { keyword }, { signal });
        return (data ?? []).filter(({ state }) => state === 'INVITABLE').map(({ user }) => user);
      } catch (error) {
        if (error instanceof ApiError && error.httpStatus === 401) return null;
        if (error instanceof ApiError && error.httpStatus === 403 && error.customStatusCode === 9003) {
          void refetchWithNewRequest(client, getOrganizationQueryKey(organizationId));
          return null;
        }
        throw error;
      }
    },
  });
}
