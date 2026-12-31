import { useMutation, useQueryClient } from '@tanstack/react-query';

import { getMyAgentListQueryKey } from '@/entities/agent/api/use-get-my-agent-list';
import { createAgentApi, type CreateAgentRequest } from '@/shared/api/generated';
import { refetchWithNewRequest } from '@/shared/api/refetch-with-new-request';

export function useCreateAgent() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (request: CreateAgentRequest) => createAgentApi(request),
    onSuccess: () => {
      void refetchWithNewRequest(client, getMyAgentListQueryKey());
    },
  });
}
