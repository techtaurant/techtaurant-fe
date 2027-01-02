import { type QueryKey, useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query';

import {
  getInviteCandidatesQueryKey,
  getOrganizationMembersQueryKey,
  getOrganizationQueryKey,
} from '@/entities/organization';
import { getMeQueryKey, useCachedMe, useEnsureLoggedIn } from '@/entities/user';
import { ApiError } from '@/shared/api/api-error';
import { type GetMeApiQueryResult, type OrganizationMemberResponse, updateMemberRoleApi } from '@/shared/api/generated';
import { refetchWithNewRequest } from '@/shared/api/refetch-with-new-request';
import { toast } from '@/shared/ui/toast';

const LAST_ADMIN = '마지막 관리자는 바꾸거나 내보낼 수 없어요';
const LEFT = '이미 조직을 나간 사람이에요';
const DENIED = '조직 관리자만 할 수 있어요';
const FAILED = '역할을 바꾸지 못했어요. 잠시 후 다시 시도해 주세요.';

export function useUpdateOrganizationMemberRole(
  id: string,
  { user, role }: OrganizationMemberResponse,
  close: () => void,
) {
  const client = useQueryClient();
  const ensureLoggedIn = useEnsureLoggedIn();
  const viewerId = useCachedMe().data?.data?.id;
  const mutationKey = ['changeMember', id, user.id, viewerId];
  const busy = useIsMutating({ mutationKey }) > 0;
  const current = () => {
    const me = client.getQueryState<GetMeApiQueryResult>(getMeQueryKey());
    return !!viewerId && me?.status === 'success' && me.data?.data?.id === viewerId;
  };
  const members = getOrganizationMembersQueryKey(id);
  const organization = getOrganizationQueryKey(id);
  const refresh = (...keys: QueryKey[]) => Promise.all(keys.map((key) => refetchWithNewRequest(client, key)));
  function fail(message: string, ...keys: QueryKey[]) {
    toast.error(message);
    return refresh(...keys);
  }
  const promote = role === 'MEMBER';
  const { mutate } = useMutation({
    mutationKey,
    mutationFn: () => updateMemberRoleApi(id, user.id, { role: promote ? 'ADMIN' : 'MEMBER' }),
    onSuccess: () => {
      if (current()) toast.success(`${user.name} 님을 ${promote ? '관리자' : '멤버'}로 바꿨어요`);
      return refresh(members, organization, getInviteCandidatesQueryKey(id));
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
      toast.error(FAILED);
    },
    onSettled: close,
  });
  function update() {
    if (!client.isMutating({ mutationKey }) && current() && ensureLoggedIn()) mutate();
  }
  return { busy, update };
}
