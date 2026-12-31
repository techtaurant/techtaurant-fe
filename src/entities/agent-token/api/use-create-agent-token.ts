import { useMutation, useQueryClient } from '@tanstack/react-query';

import { getAgentTokenListQueryKey } from '@/entities/agent-token/api/use-get-agent-token-list';
import { createAgentTokenApi, type CreateAgentTokenRequest } from '@/shared/api/generated';
import { refetchWithNewRequest } from '@/shared/api/refetch-with-new-request';

export function useCreateAgentToken(onCreated: (secret: string) => void) {
  const client = useQueryClient();

  return useMutation({
    gcTime: 0,
    mutationFn: async (request: CreateAgentTokenRequest) => {
      const { data } = await createAgentTokenApi(request);
      if (!data?.token) throw new Error('토큰 원문이 없습니다.');
      // 원문은 창에만 전달하고 요청 결과 캐시에 남기지 않는다.
      onCreated(data.token);
    },
    onSuccess: () => {
      void refetchWithNewRequest(client, getAgentTokenListQueryKey());
    },
  });
}
