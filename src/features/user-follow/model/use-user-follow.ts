'use client';

import { useIsMutating, useQueryClient } from '@tanstack/react-query';

import {
  getUserFollowCountsQueryKey,
  getUserFollowersQueryKey,
  getUserFollowingsQueryKey,
  getUserProfileQueryKey,
  useEnsureLoggedIn,
  useGetMe,
  useGetUserFollowings,
} from '@/entities/user';
import { useFollowUserApi, useUnfollowUserApi } from '@/shared/api/generated';
import { refreshCachedSearchUserLists } from '@/shared/api/refresh-cached-lists';

type Params = {
  userId: string;
  onError?: (nextFollowingState: boolean) => void;
  onSuccess?: (nextFollowingState: boolean) => void;
};

export const useUserFollow = ({ userId, onError, onSuccess }: Params) => {
  const queryClient = useQueryClient();
  const { data: me, isPending: isAuthPending } = useGetMe();
  const ensureLoggedIn = useEnsureLoggedIn();
  const currentUserId = me?.id;
  const followingsQuery = useGetUserFollowings({
    enabled: Boolean(currentUserId),
    userId: currentUserId,
  });

  const handleSuccess = async (nextFollowingState: boolean) => {
    if (!currentUserId) return;
    void refreshCachedSearchUserLists(queryClient);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: getUserFollowingsQueryKey(currentUserId) }),
      queryClient.invalidateQueries({ queryKey: getUserFollowersQueryKey(userId) }),
      queryClient.invalidateQueries({ queryKey: getUserFollowCountsQueryKey(userId) }),
      queryClient.invalidateQueries({ queryKey: getUserFollowCountsQueryKey(currentUserId) }),
      queryClient.invalidateQueries({ queryKey: getUserProfileQueryKey(userId) }),
    ]);
    onSuccess?.(nextFollowingState);
  };

  const mutationKey = ['userFollow', currentUserId, userId];
  const followMutation = useFollowUserApi({
    mutation: {
      mutationKey,
      onSuccess: () => handleSuccess(true),
      onError: () => onError?.(true),
    },
  });
  const unfollowMutation = useUnfollowUserApi({
    mutation: {
      mutationKey,
      onSuccess: () => handleSuccess(false),
      onError: () => onError?.(false),
    },
  });
  const isOwnUser = currentUserId === userId;
  const isFollowing = Boolean(followingsQuery.data?.some((user) => user.userId === userId));
  const isFollowMutationPending = useIsMutating({ mutationKey }) > 0;
  const isUpdating = isFollowMutationPending || followingsQuery.isFetching;

  const toggleFollow = () => {
    if (isOwnUser || isUpdating || !ensureLoggedIn()) return false;
    // 목록 재조회나 다른 행의 요청이 시작된 직후, 버튼이 다시 그려지기 전의 입력도 막는다.
    if (currentUserId && queryClient.isFetching({ queryKey: getUserFollowingsQueryKey(currentUserId) }) > 0)
      return false;
    if (queryClient.isMutating({ mutationKey }) > 0) return false;

    const mutation = isFollowing ? unfollowMutation : followMutation;
    mutation.mutate({ targetUserId: userId });
    return true;
  };

  return {
    isAuthPending,
    isFollowingPending: followingsQuery.isPending,
    isFollowingLoadError: followingsQuery.isLoadingError,
    refetchFollowings: followingsQuery.refetch,
    isFollowing,
    isFollowMutationPending,
    isUpdating,
    isOwnUser,
    toggleFollow,
  };
};
