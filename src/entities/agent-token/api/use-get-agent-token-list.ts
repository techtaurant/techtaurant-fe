import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { ApiError } from '@/shared/api/api-error';
import { getAgentTokensApi, getGetAgentTokensApiQueryKey } from '@/shared/api/generated';

export const getAgentTokenListQueryKey = (viewerId?: string) => {
  const key = getGetAgentTokensApiQueryKey();
  return viewerId ? [...key, { viewerId }] : key;
};

export const useGetAgentTokenList = (viewerId: string) => {
  const client = useQueryClient();
  const list = useQuery({
    queryKey: getAgentTokenListQueryKey(viewerId),
    staleTime: 0,
    gcTime: 0,
    queryFn: async ({ signal }) => {
      try {
        const { data } = await getAgentTokensApi({ signal });
        return data ?? [];
      } catch (error) {
        // 로그인이 만료되면 다음 조회가 성공할 때까지 이전 목록을 숨긴다.
        if (error instanceof ApiError && error.httpStatus === 401) return null;
        throw error;
      }
    },
  });

  useEffect(() => {
    return () => {
      // 화면에 바로 돌아와도 이전 목록이 보이지 않도록 마지막 구독이 끝나면 즉시 지운다.
      client.removeQueries({ queryKey: getAgentTokenListQueryKey(viewerId), exact: true, type: 'inactive' });
    };
  }, [client, viewerId]);

  return list;
};
