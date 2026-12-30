'use client';

import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query';

import { getMyOrganizationFollowsQueryKey, getOrganizationQueryKey } from '@/entities/organization';
import { useEnsureLoggedIn } from '@/entities/user';
import { followOrganizationApi, unfollowOrganizationApi } from '@/shared/api/generated';
import { refetchWithNewRequest } from '@/shared/api/refetch-with-new-request';
import { refreshCachedSearchOrganizationLists } from '@/shared/api/refresh-cached-lists';
import { toast } from '@/shared/ui/toast';

const FOLLOW_ERROR = '팔로우하지 못했어요. 잠시 후 다시 시도해 주세요.';
const UNFOLLOW_ERROR = '팔로우를 취소하지 못했어요. 잠시 후 다시 시도해 주세요.';

type Params = {
  organizationId: string;
  organizationName: string;
  isFollowing: boolean;
  onSuccess?: (nextFollowingState: boolean) => void;
};

export const useOrganizationFollow = ({ organizationId, organizationName, isFollowing, onSuccess }: Params) => {
  const queryClient = useQueryClient();
  const ensureLoggedIn = useEnsureLoggedIn();
  // 화면을 떠났다 돌아와도 처리 중인 것을 알 수 있도록, 이 훅의 상태가 아니라 조직마다의 키로 센다.
  const mutationKey = ['organizationFollow', organizationId];
  const isUpdating = useIsMutating({ mutationKey }) > 0;

  const { mutate: changeFollow } = useMutation({
    mutationKey,
    mutationFn: async (nextFollowingState: boolean) => {
      await (nextFollowingState ? followOrganizationApi(organizationId) : unfollowOrganizationApi(organizationId));
    },
    onSuccess: async (_response, nextFollowingState) => {
      toast.success(
        nextFollowingState
          ? `${organizationName} 팔로우를 시작했어요. 새 글이 팔로잉 피드에 보여요`
          : `${organizationName} 팔로우를 취소했어요`,
      );
      void refreshCachedSearchOrganizationLists(queryClient);
      void refetchWithNewRequest(queryClient, getMyOrganizationFollowsQueryKey());
      // 다시 읽을 때까지 처리 중으로 둔다. 그 전에 옛 버튼을 누르면 방금 한 일을 되돌린다.
      await queryClient.invalidateQueries({ queryKey: getOrganizationQueryKey(organizationId) });
      onSuccess?.(nextFollowingState);
    },
    onError: (_error, nextFollowingState) => {
      toast.error(nextFollowingState ? FOLLOW_ERROR : UNFOLLOW_ERROR);
    },
  });

  const toggleFollow = () => {
    // isUpdating은 다시 그려진 뒤에야 바뀌므로, 그 전에 또 누른 것은 지금 값으로 막는다.
    if (queryClient.isMutating({ mutationKey }) > 0) return;
    if (!ensureLoggedIn()) return;

    changeFollow(!isFollowing);
  };

  return { isUpdating, toggleFollow };
};
