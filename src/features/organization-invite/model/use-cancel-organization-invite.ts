import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query';

import {
  getInviteCandidatesQueryKey,
  getOrganizationInvitesQueryKey,
  getOrganizationMembersQueryKey,
  getOrganizationQueryKey,
} from '@/entities/organization';
import { getMeQueryKey, useEnsureLoggedIn } from '@/entities/user';
import { ApiError } from '@/shared/api/api-error';
import {
  cancelInviteApi,
  type GetMeApiQueryResult,
  type GetOrganizationApiQueryResult,
  type OrganizationInviteResponse,
} from '@/shared/api/generated';
import { refetchWithNewRequest } from '@/shared/api/refetch-with-new-request';
import { toast } from '@/shared/ui/toast';

const HANDLED = '이미 처리된 초대예요';
const DENIED = '조직 관리자만 할 수 있어요';
const FAILED = '초대를 취소하지 못했어요. 잠시 후 다시 시도해 주세요.';

export function useCancelOrganizationInvite(
  organizationId: string,
  viewerId: string,
  { inviteId, invitee }: OrganizationInviteResponse,
) {
  const client = useQueryClient();
  const ensureLoggedIn = useEnsureLoggedIn();
  const mutationKey = ['cancelOrganizationInvite', organizationId, viewerId, inviteId];
  const busy = useIsMutating({ mutationKey }) > 0;
  const organizationKey = getOrganizationQueryKey(organizationId);
  function isCurrentAdmin() {
    const me = client.getQueryState<GetMeApiQueryResult>(getMeQueryKey());
    const role = client.getQueryData<GetOrganizationApiQueryResult>(organizationKey)?.data?.viewerRole;
    return me?.status === 'success' && me.data?.data?.id === viewerId && role === 'ADMIN';
  }
  function refreshInvites() {
    return Promise.all([
      refetchWithNewRequest(client, getOrganizationInvitesQueryKey(organizationId)),
      refetchWithNewRequest(client, getInviteCandidatesQueryKey(organizationId)),
    ]);
  }

  const { mutate } = useMutation({
    mutationKey,
    mutationFn: () => cancelInviteApi(organizationId, inviteId),
    onSuccess: () => {
      if (isCurrentAdmin()) toast.success(`${invitee.name} 님에게 보낸 초대를 취소했어요`);
      return refreshInvites();
    },
    onError: (error) => {
      if (!isCurrentAdmin()) return;
      if (error instanceof ApiError) {
        const { httpStatus, customStatusCode } = error;
        if (httpStatus === 401) return refetchWithNewRequest(client, getMeQueryKey());
        if (httpStatus === 403 && customStatusCode === 9003) {
          toast.error(DENIED);
          return client.resetQueries({ queryKey: organizationKey, exact: true });
        }
        if (httpStatus === 404 && customStatusCode === 9006) {
          toast(HANDLED);
          return Promise.all([
            refreshInvites(),
            refetchWithNewRequest(client, getOrganizationMembersQueryKey(organizationId)),
          ]);
        }
      }
      toast.error(FAILED);
    },
  });

  function cancel() {
    if (!client.isMutating({ mutationKey }) && isCurrentAdmin() && ensureLoggedIn()) mutate();
  }
  return { busy, cancel };
}
