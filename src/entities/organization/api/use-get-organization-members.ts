import { useGetMembersApi } from '@/shared/api/generated';

export function useGetOrganizationMembers(organizationId: string, enabled: boolean) {
  return useGetMembersApi(organizationId, {
    query: { enabled, staleTime: 0, select: ({ data }) => data ?? [] },
  });
}
