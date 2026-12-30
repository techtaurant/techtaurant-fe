import { getGetReceivedPendingInvitesApiQueryKey, useGetReceivedPendingInvitesApi } from '@/shared/api/generated';

export const getMyOrganizationInvitesQueryKey = getGetReceivedPendingInvitesApiQueryKey;

export function useGetMyOrganizationInvites(viewerId: string | null) {
  return useGetReceivedPendingInvitesApi({
    query: {
      queryKey: [...getMyOrganizationInvitesQueryKey(), viewerId],
      enabled: !!viewerId,
      gcTime: 0,
      staleTime: 0,
      select: ({ data }) => (Array.isArray(data) ? data : []),
    },
  });
}
