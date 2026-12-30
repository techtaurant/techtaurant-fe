'use client';

import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query';

import {
  getMyOrganizationInvitesQueryKey,
  getOrganizationMembersQueryKey,
  getOrganizationQueryKey,
} from '@/entities/organization';
import { useEnsureLoggedIn, useGetMe } from '@/entities/user';
import { ApiError } from '@/shared/api/api-error';
import { acceptInviteApi, declineInviteApi } from '@/shared/api/generated';
import { refetchWithNewRequest } from '@/shared/api/refetch-with-new-request';
import { toast } from '@/shared/ui/toast';

const DECLINED = '초대를 거절했어요';
const EXPIRED = '만료된 초대예요. 관리자에게 다시 초대를 부탁해 주세요';
const ALREADY_HANDLED = '이미 처리된 초대예요';
const RESPONSE_ERROR = '초대에 답하지 못했어요. 잠시 후 다시 시도해 주세요.';

type InviteResponse = 'ACCEPTED' | 'DECLINED';
type Params = {
  inviteId: string;
  organizationId: string;
  organizationName: string;
  onSuccess?: (response: InviteResponse) => void;
  onError?: () => void;
};

export function useOrganizationInviteResponse(params: Params) {
  const { inviteId, organizationId, organizationName, onSuccess, onError } = params;
  const client = useQueryClient();
  const ensureLoggedIn = useEnsureLoggedIn();
  const { error } = useGetMe();
  const mutationKey = ['organizationInviteResponse', inviteId];
  const isResponding = useIsMutating({ mutationKey }) > 0;
  const refreshInvites = () => refetchWithNewRequest(client, getMyOrganizationInvitesQueryKey());
  const refreshOrganization = () => refetchWithNewRequest(client, getOrganizationQueryKey(organizationId));

  const { mutate } = useMutation({
    mutationKey,
    mutationFn: (answer: InviteResponse) =>
      answer === 'ACCEPTED' ? acceptInviteApi(inviteId) : declineInviteApi(inviteId),
    onSuccess: async (_, answer) => {
      toast.success(answer === 'ACCEPTED' ? `${organizationName} 멤버가 됐어요` : DECLINED);
      if (answer === 'ACCEPTED') {
        void refetchWithNewRequest(client, getOrganizationMembersQueryKey(organizationId));
        await refreshOrganization();
      }
      await refreshInvites();
      onSuccess?.(answer);
    },
    onError: async (failure) => {
      if (failure instanceof ApiError && failure.httpStatus === 410 && failure.customStatusCode === 9008) {
        toast(EXPIRED);
        await refreshInvites();
      } else if (failure instanceof ApiError && failure.httpStatus === 404 && failure.customStatusCode === 9006) {
        toast(ALREADY_HANDLED);
        await Promise.all([refreshOrganization(), refreshInvites()]);
      } else toast.error(RESPONSE_ERROR);
      onError?.();
    },
  });

  const respond = (answer: InviteResponse) => {
    if (client.isMutating({ mutationKey }) || (error instanceof ApiError && error.httpStatus === 401)) return;
    if (ensureLoggedIn()) mutate(answer);
  };
  return { isResponding, acceptInvite: () => respond('ACCEPTED'), declineInvite: () => respond('DECLINED') };
}
