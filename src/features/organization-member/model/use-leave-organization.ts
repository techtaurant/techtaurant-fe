'use client';

import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query';

import {
  getOrganizationMembersQueryKey,
  getOrganizationQueryKey,
  getOrganizationSeriesQueryKey,
  getUserOrganizationsQueryKey,
} from '@/entities/organization';
import { getMeQueryKey, useEnsureLoggedIn } from '@/entities/user';
import { ApiError } from '@/shared/api/api-error';
import { deleteMemberApi, type GetMeApiQueryResult, type OrganizationResponse } from '@/shared/api/generated';
import { refetchWithNewRequest } from '@/shared/api/refetch-with-new-request';
import { toast } from '@/shared/ui/toast';

const LEAVE_ERROR = '조직을 나가지 못했어요. 잠시 후 다시 시도해 주세요.';

export function useLeaveOrganization({ id, name }: OrganizationResponse, userId: string, close: () => void) {
  const client = useQueryClient();
  const ensureLoggedIn = useEnsureLoggedIn();
  const mutationKey = ['leaveOrganization', id, userId];
  const isLeaving = useIsMutating({ mutationKey }) > 0;
  const refreshMembers = () => refetchWithNewRequest(client, getOrganizationMembersQueryKey(id));
  const refreshOrganization = () => refetchWithNewRequest(client, getOrganizationQueryKey(id));
  const isCurrentViewer = () => {
    const me = client.getQueryState<GetMeApiQueryResult>(getMeQueryKey());
    return me?.data?.data?.id === userId && !(me.error instanceof ApiError && me.error.httpStatus === 401);
  };

  const { mutate } = useMutation({
    mutationKey,
    mutationFn: () => deleteMemberApi(id, userId),
    onSuccess: () => {
      close();
      if (isCurrentViewer()) toast.success(`${name}에서 나왔어요`);
      return Promise.all([
        refreshOrganization(),
        refreshMembers(),
        refetchWithNewRequest(client, getOrganizationSeriesQueryKey(id)),
        refetchWithNewRequest(client, getUserOrganizationsQueryKey(userId)),
      ]);
    },
    onError: (error) => {
      if (error instanceof ApiError && error.httpStatus === 409 && error.customStatusCode === 9005) {
        close();
        return refreshMembers();
      }
      if (error instanceof ApiError && error.httpStatus === 404 && error.customStatusCode === 9004) {
        close();
        return Promise.all([refreshOrganization(), refreshMembers()]);
      }
      if (isCurrentViewer()) toast.error(LEAVE_ERROR);
    },
  });

  const leave = () => {
    if (!client.isMutating({ mutationKey }) && isCurrentViewer() && ensureLoggedIn()) mutate();
  };
  return { leave, isLeaving };
}
