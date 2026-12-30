'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';

import { refreshCachedMessages } from '@/entities/message';
import { refreshCachedNotifications } from '@/entities/notification';
import { getPostDetailQueryKey, useDeletePost } from '@/entities/post-detail';
import { removeCachedPost } from '@/entities/post-list';
import { getUserProfileQueryKey } from '@/entities/user';

type Params = {
  authorId: string;
  onError: () => void;
  onSuccess: () => void;
  postId: string;
};

export const useDeletePostDetail = ({ authorId, onError, onSuccess, postId }: Params) => {
  const queryClient = useQueryClient();
  const deleteMutation = useDeletePost();
  const isRequestedRef = useRef(false);

  const deletePost = async () => {
    // isPending은 화면을 다시 그린 뒤에야 바뀐다. 그 전에 또 누르면 이미 지운 글을 다시 지우다 실패했다고 알리게 된다.
    if (isRequestedRef.current) return;
    isRequestedRef.current = true;

    try {
      // mutate에 넘긴 콜백은 화면을 떠나면 불리지 않는다. 떠난 뒤에 지워져도 캐시를 정리하도록 기다린다.
      await deleteMutation.mutateAsync({ postId });
    } catch {
      isRequestedRef.current = false;
      onError();
      return;
    }

    onSuccess();
    queryClient.removeQueries({ queryKey: getPostDetailQueryKey(postId) });
    void removeCachedPost(queryClient, postId);
    refreshCachedNotifications(queryClient);
    void refreshCachedMessages(queryClient);
    void queryClient.invalidateQueries({ queryKey: getUserProfileQueryKey(authorId) });
  };

  return {
    deletePost,
    isPostDeleting: deleteMutation.isPending,
  };
};
