import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query';

import { getAgentTokenListQueryKey } from '@/entities/agent-token/api/use-get-agent-token-list';
import { ApiError } from '@/shared/api/api-error';
import { getGetMeApiQueryKey, type GetMeApiQueryResult, revokeAgentTokenApi } from '@/shared/api/generated';
import { refetchWithNewRequest } from '@/shared/api/refetch-with-new-request';
import { toast } from '@/shared/ui/toast';

const ALREADY_REVOKED = 13010;

async function revokeToken({ tokenId }: { tokenId: string; viewerId: string }) {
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

export function useRevokeAgentToken(tokenId: string, close: () => void) {
  const client = useQueryClient();
  const mutationKey = ['revokeAgentToken', tokenId];
  const isRevoking = useIsMutating({ mutationKey }) > 0;
  const getViewerId = () => {
    const me = client.getQueryState<GetMeApiQueryResult>(getGetMeApiQueryKey());
    if (me?.error instanceof ApiError && me.error.httpStatus === 401) return;
    return me?.data?.data?.id;
  };

  const { mutate } = useMutation({
    mutationKey,
    mutationFn: revokeToken,
    onSuccess: (result, { viewerId }) => {
      void refetchWithNewRequest(client, getAgentTokenListQueryKey());
      if (viewerId !== getViewerId()) return;
      if (result === 'alreadyRevoked') toast.info('이미 폐기한 토큰이에요.');
      else toast.success('토큰을 폐기했어요. 이 토큰으로 오는 요청은 이제 거절돼요');
    },
    onError: (_, { viewerId }) => {
      if (viewerId === getViewerId()) toast.error('토큰을 폐기하지 못했어요. 잠시 후 다시 시도해 주세요.');
    },
  });

  const revoke = () => {
    const viewerId = getViewerId();
    if (viewerId && !client.isMutating({ mutationKey })) mutate({ tokenId, viewerId }, { onSuccess: close });
  };
  return { revoke, isRevoking };
}
