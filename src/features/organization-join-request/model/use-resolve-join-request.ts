'use client';

import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query';

import {
  getOrganizationInvitesQueryKey,
  getOrganizationJoinRequestsQueryKey,
  getOrganizationMembersQueryKey,
  getOrganizationQueryKey,
} from '@/entities/organization';
import { getMeQueryKey, useEnsureLoggedIn } from '@/entities/user';
import { ApiError } from '@/shared/api/api-error';
import { approveJoinRequestApi, type GetMeApiQueryResult, rejectJoinRequestApi } from '@/shared/api/generated';
import { refetchWithNewRequest } from '@/shared/api/refetch-with-new-request';
import { toast } from '@/shared/ui/toast';

const HANDLED = '이미 처리된 요청이에요';
type Action = '승인' | '거절';

export function useResolveJoinRequest(id: string, requestId: string, name: string, viewerId: string) {
  const client = useQueryClient();
  const ensureLoggedIn = useEnsureLoggedIn();
  const mutationKey = ['resolveJoinRequest', id, requestId, viewerId];
  const busy = useIsMutating({ mutationKey }) > 0;
  const refreshRequests = () => refetchWithNewRequest(client, getOrganizationJoinRequestsQueryKey(id));
  const refreshOrganization = () => refetchWithNewRequest(client, getOrganizationQueryKey(id));
  const isCurrentViewer = () => {
    const me = client.getQueryState<GetMeApiQueryResult>(getMeQueryKey());
    return me?.data?.data?.id === viewerId && !(me.error instanceof ApiError && me.error.httpStatus === 401);
  };

  const { mutate } = useMutation({
    mutationKey,
    mutationFn: (action: Action) =>
      action === '승인' ? approveJoinRequestApi(id, requestId) : rejectJoinRequestApi(id, requestId),
    onSuccess: (_, action) => {
      if (isCurrentViewer()) {
        toast.success(action === '승인' ? `${name} 님이 멤버가 됐어요` : `${name} 님의 가입 요청을 거절했어요`);
      }
      if (action === '거절') return refreshRequests();
      void refetchWithNewRequest(client, getOrganizationInvitesQueryKey(id));
      const members = refetchWithNewRequest(client, getOrganizationMembersQueryKey(id));
      return Promise.all([refreshRequests(), members, refreshOrganization()]);
    },
    onError: (error, action) => {
      if (!isCurrentViewer()) return;
      if (error instanceof ApiError) {
        const { httpStatus, customStatusCode } = error;
        if (httpStatus === 401) return refetchWithNewRequest(client, getMeQueryKey());
        if (httpStatus === 403 && customStatusCode === 9003) return refreshOrganization();
        if ((httpStatus === 409 && customStatusCode === 9014) || (httpStatus === 404 && customStatusCode === 9013)) {
          toast(HANDLED);
          return refreshRequests();
        }
      }
      toast.error(`요청을 ${action}하지 못했어요. 잠시 후 다시 시도해 주세요.`);
    },
  });

  function resolve(action: Action) {
    if (!client.isMutating({ mutationKey }) && isCurrentViewer() && ensureLoggedIn()) mutate(action);
  }
  return { resolve, busy };
}
