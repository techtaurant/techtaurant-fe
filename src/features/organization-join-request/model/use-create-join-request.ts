'use client';

import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query';

import { getOrganizationQueryKey } from '@/entities/organization';
import { ApiError } from '@/shared/api/api-error';
import { createJoinRequestApi } from '@/shared/api/generated';
import { refetchWithNewRequest } from '@/shared/api/refetch-with-new-request';
import { toast } from '@/shared/ui/toast';

const REQUESTED = '가입을 요청했어요. 관리자가 승인하면 알려 드려요';
const REQUEST_ERROR = '가입을 요청하지 못했어요. 잠시 후 다시 시도해 주세요.';
const ALREADY_MEMBER = 9010;
const INVITE_ONLY = 9011;
const ALREADY_REQUESTED = 9012;

function hasRelationChanged(error: Error) {
  if (!(error instanceof ApiError)) return false;
  const { httpStatus, customStatusCode } = error;
  return (
    (httpStatus === 409 && (customStatusCode === ALREADY_MEMBER || customStatusCode === ALREADY_REQUESTED)) ||
    (httpStatus === 403 && customStatusCode === INVITE_ONLY)
  );
}

export function useCreateJoinRequest(organizationId: string, close: () => void) {
  const client = useQueryClient();
  const mutationKey = ['createJoinRequest', organizationId];
  const isSending = useIsMutating({ mutationKey }) > 0;

  const refresh = () => {
    close();
    return refetchWithNewRequest(client, getOrganizationQueryKey(organizationId));
  };

  const { mutate } = useMutation({
    mutationKey,
    mutationFn: (message: string) => createJoinRequestApi(organizationId, message.trim() ? { message } : {}),
    onSuccess: () => {
      toast.success(REQUESTED);
      return refresh();
    },
    onError: (error) => {
      if (hasRelationChanged(error)) return refresh();
      toast.error(REQUEST_ERROR);
    },
  });

  const send = (message: string) => {
    if (!client.isMutating({ mutationKey })) mutate(message);
  };

  return { send, isSending };
}
