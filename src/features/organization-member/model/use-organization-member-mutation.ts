import { type QueryKey, useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query';

import {
  getInviteCandidatesQueryKey,
  getOrganizationMembersQueryKey,
  getOrganizationQueryKey,
} from '@/entities/organization';
import { getMeQueryKey, useCachedMe, useEnsureLoggedIn } from '@/entities/user';
import { ApiError } from '@/shared/api/api-error';
import type { GetMeApiQueryResult } from '@/shared/api/generated';
import { refetchWithNewRequest } from '@/shared/api/refetch-with-new-request';
import { toast } from '@/shared/ui/toast';

const LAST_ADMIN = '마지막 관리자는 바꾸거나 내보낼 수 없어요';
const LEFT = '이미 조직을 나간 사람이에요';
const DENIED = '조직 관리자만 할 수 있어요';

type MemberMutation = {
  organizationId: string;
  userId: string;
  close: () => void;
  mutationFn: () => Promise<unknown>;
  successMessage: string;
  failureMessage: string;
};

export function useOrganizationMemberMutation({
  organizationId,
  userId,
  close,
  mutationFn,
  successMessage,
  failureMessage,
}: MemberMutation) {
  const client = useQueryClient();
  const ensureLoggedIn = useEnsureLoggedIn();
  const viewerId = useCachedMe().data?.data?.id;
  const mutationKey = ['changeMember', organizationId, userId, viewerId];
  const busy = useIsMutating({ mutationKey }) > 0;
  const current = () => {
    const me = client.getQueryState<GetMeApiQueryResult>(getMeQueryKey());
    return !!viewerId && me?.status === 'success' && me.data?.data?.id === viewerId;
  };
  const members = getOrganizationMembersQueryKey(organizationId);
  const organization = getOrganizationQueryKey(organizationId);
  const refresh = (...keys: QueryKey[]) => Promise.all(keys.map((key) => refetchWithNewRequest(client, key)));
  function fail(message: string, ...keys: QueryKey[]) {
    toast.error(message);
    return refresh(...keys);
  }
  const { mutate } = useMutation({
    mutationKey,
    mutationFn,
    onSuccess: () => {
      if (current()) toast.success(successMessage);
      return refresh(members, organization, getInviteCandidatesQueryKey(organizationId));
    },
    onError: (error) => {
      if (!current()) return;
      if (error instanceof ApiError) {
        const { httpStatus, customStatusCode } = error;
        if (httpStatus === 401) return refresh(getMeQueryKey());
        if (httpStatus === 403 && customStatusCode === 9003) return fail(DENIED, organization);
        if (httpStatus === 409 && customStatusCode === 9005) return fail(LAST_ADMIN, members, organization);
        if (httpStatus === 404 && customStatusCode === 9004) return fail(LEFT, members);
      }
      toast.error(failureMessage);
    },
    onSettled: close,
  });
  function run() {
    if (!client.isMutating({ mutationKey }) && current() && ensureLoggedIn()) mutate();
  }
  return { busy, run };
}
