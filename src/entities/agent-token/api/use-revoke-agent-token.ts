import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query';

import { getAgentTokenListQueryKey } from '@/entities/agent-token/api/use-get-agent-token-list';
import { ApiError } from '@/shared/api/api-error';
import { revokeAgentTokenApi } from '@/shared/api/generated';
import { refetchWithNewRequest } from '@/shared/api/refetch-with-new-request';

const ALREADY_REVOKED = 13010;

async function revokeToken(tokenId: string) {
  try {
    await revokeAgentTokenApi(tokenId);
    return 'revoked' as const;
  } catch (error) {
    if (error instanceof ApiError && error.httpStatus === 404 && error.customStatusCode === ALREADY_REVOKED) {
      return 'alreadyRevoked' as const;
    }
    throw error;
  }
}

export function useRevokeAgentToken(tokenId: string) {
  const client = useQueryClient();
  const mutationKey = ['revokeAgentToken', tokenId];
  const isRevoking = useIsMutating({ mutationKey }) > 0;
  const { mutate } = useMutation({
    mutationKey,
    mutationFn: () => revokeToken(tokenId),
    onSuccess: () => {
      void refetchWithNewRequest(client, getAgentTokenListQueryKey());
    },
  });

  const revoke = (options: Parameters<typeof mutate>[1]) => {
    if (!client.isMutating({ mutationKey })) mutate(undefined, options);
  };
  return { revoke, isRevoking };
}
