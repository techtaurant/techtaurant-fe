import { useQuery } from '@tanstack/react-query';

import { ApiError } from '@/shared/api/api-error';
import { getGetMyAgentsApiQueryKey, getMyAgentsApi } from '@/shared/api/generated';

export function getMyAgentListQueryKey(viewerId?: string) {
  const key = getGetMyAgentsApiQueryKey();
  return viewerId ? [...key, { viewerId }] : key;
}

export function useGetMyAgentList(viewerId: string) {
  return useQuery({
    queryKey: getMyAgentListQueryKey(viewerId),
    staleTime: 0,
    gcTime: 0,
    queryFn: async ({ signal }) => {
      try {
        const { data } = await getMyAgentsApi({ signal });
        return data ?? [];
      } catch (error) {
        if (error instanceof ApiError && error.httpStatus === 401) return null;
        throw error;
      }
    },
  });
}
