'use client';

import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query';

import { getOrganizationQueryKey } from '@/entities/organization';
import { useEnsureLoggedIn } from '@/entities/user';
import { ApiError } from '@/shared/api/api-error';
import { cancelMyJoinRequestApi } from '@/shared/api/generated';
import { refetchWithNewRequest } from '@/shared/api/refetch-with-new-request';
import { toast } from '@/shared/ui/toast';

const REQUEST_NOT_FOUND = 9013;
const CANCELED = '가입 요청을 취소했어요';
const ALREADY_HANDLED = '이미 처리된 요청이에요';
const CANCEL_ERROR = '가입 요청을 취소하지 못했어요. 잠시 후 다시 시도해 주세요.';

export function useCancelJoinRequest(organizationId: string) {
  const client = useQueryClient();
  const ensureLoggedIn = useEnsureLoggedIn();
  const mutationKey = ['cancelJoinRequest', organizationId];
  const isCanceling = useIsMutating({ mutationKey }) > 0;
  const refreshOrganization = () => refetchWithNewRequest(client, getOrganizationQueryKey(organizationId));

  const { mutate } = useMutation({
    mutationKey,
    mutationFn: () => cancelMyJoinRequestApi(organizationId),
    onSuccess: () => {
      toast.success(CANCELED);
      return refreshOrganization();
    },
    onError: (error) => {
      if (error instanceof ApiError && error.httpStatus === 404 && error.customStatusCode === REQUEST_NOT_FOUND) {
        toast(ALREADY_HANDLED);
        return refreshOrganization();
      }
      toast.error(CANCEL_ERROR);
    },
  });

  const cancel = () => {
    if (client.isMutating({ mutationKey }) || !ensureLoggedIn()) return;
    mutate();
  };

  return { cancel, isCanceling };
}
