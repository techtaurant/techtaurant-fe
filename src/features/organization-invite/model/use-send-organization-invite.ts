import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query';

import {
  getInviteCandidatesQueryKey,
  getOrganizationInvitesQueryKey,
  getOrganizationMembersQueryKey,
  getOrganizationQueryKey,
} from '@/entities/organization';
import { getMeQueryKey, useEnsureLoggedIn } from '@/entities/user';
import { ApiError } from '@/shared/api/api-error';
import { createInvitesApi, type GetMeApiQueryResult, type UserSummaryResponse } from '@/shared/api/generated';
import { refetchWithNewRequest } from '@/shared/api/refetch-with-new-request';
import { toast } from '@/shared/ui/toast';

const FAILED = '초대를 보내지 못했어요. 잠시 후 다시 시도해 주세요.';

export function useSendOrganizationInvite(id: string, viewerId: string) {
  const client = useQueryClient();
  const ensureLoggedIn = useEnsureLoggedIn();
  const mutationKey = ['sendOrganizationInvite', id, viewerId];
  const busy = useIsMutating({ mutationKey }) > 0;
  const isCurrentViewer = () => {
    const me = client.getQueryState<GetMeApiQueryResult>(getMeQueryKey());
    return me?.data?.data?.id === viewerId && !(me.error instanceof ApiError && me.error.httpStatus === 401);
  };

  const { mutate } = useMutation({
    mutationKey,
    mutationFn: async (user: UserSummaryResponse) => {
      const { data } = await createInvitesApi(id, { inviteeUserIds: [user.id], role: 'MEMBER' });
      const result = data?.find(({ inviteeUserId }) => inviteeUserId === user.id)?.result;
      if (!result) throw new Error(FAILED);
      return result;
    },
    onSuccess: (result, user) => {
      if (isCurrentViewer()) {
        if (result === 'INVITED') toast.success(`${user.name} 님에게 초대를 보냈어요`);
        else toast(result === 'ALREADY_MEMBER' ? '이미 멤버예요' : '이미 초대한 사람이에요');
      }
      const listKey = result === 'ALREADY_MEMBER' ? getOrganizationMembersQueryKey : getOrganizationInvitesQueryKey;
      void refetchWithNewRequest(client, listKey(id));
      void refetchWithNewRequest(client, getInviteCandidatesQueryKey(id));
    },
    onError: (error) => {
      if (!isCurrentViewer()) return;
      if (error instanceof ApiError) {
        if (error.httpStatus === 401) return refetchWithNewRequest(client, getMeQueryKey());
        if (error.httpStatus === 403 && error.customStatusCode === 9003)
          return refetchWithNewRequest(client, getOrganizationQueryKey(id));
      }
      toast.error(FAILED);
    },
  });

  function send(user: UserSummaryResponse, onSuccess: () => void) {
    if (!client.isMutating({ mutationKey }) && isCurrentViewer() && ensureLoggedIn()) mutate(user, { onSuccess });
  }
  return { send, busy };
}
