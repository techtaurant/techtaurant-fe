'use client';

import { useQueryClient } from '@tanstack/react-query';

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

  const followMutation = useFollowUserApi({
    mutation: {
      onSuccess: () => handleSuccess(true),
      onError: () => onError?.(true),
    },
  });
  const unfollowMutation = useUnfollowUserApi({
    mutation: {
      onSuccess: () => handleSuccess(false),
      onError: () => onError?.(false),
    },
  });
  const isOwnUser = currentUserId === userId;
  const isFollowing = Boolean(followingsQuery.data?.some((user) => user.userId === userId));
  const isUpdating = followMutation.isPending || unfollowMutation.isPending || followingsQuery.isFetching;

  const toggleFollow = () => {
    if (isOwnUser || isUpdating) return;
    if (!ensureLoggedIn()) return;

    const mutation = isFollowing ? unfollowMutation : followMutation;
    mutation.mutate({ targetUserId: userId });
  };

  return {
    isAuthPending,
    isFollowingPending: followingsQuery.isPending,
    isFollowing,
    isUpdating,
    isOwnUser,
    toggleFollow,
  };
};
