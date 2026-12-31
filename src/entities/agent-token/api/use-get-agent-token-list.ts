import type { ApiError } from '@/shared/api/api-error';
import { type AgentTokenResponse, getGetAgentTokensApiQueryKey, useGetAgentTokensApi } from '@/shared/api/generated';

export const getAgentTokenListQueryKey = (viewerId?: string) => {
  const key = getGetAgentTokensApiQueryKey();
  return viewerId ? [...key, { viewerId }] : key;
};

export const useGetAgentTokenList = (viewerId: string) =>
  useGetAgentTokensApi<AgentTokenResponse[], ApiError>({
    query: {
      queryKey: getAgentTokenListQueryKey(viewerId),
      staleTime: 0,
      select: ({ data }) => data ?? [],
    },
  });
