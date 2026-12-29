'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';

import { getPostDetailQueryKey, useDeletePost } from '@/entities/post-detail';
import { getPostListQueryKey } from '@/entities/post-list';

type Params = {
  onError: () => void;
  onSuccess: () => void;
  postId: string;
};

export const useDeletePostDetail = ({ onError, onSuccess, postId }: Params) => {
  const queryClient = useQueryClient();
  const deleteMutation = useDeletePost();
  const isRequestedRef = useRef(false);

  const deletePost = () => {
    // isPending은 화면을 다시 그린 뒤에야 바뀐다. 그 전에 또 누르면 이미 지운 글을 다시 지우다 실패했다고 알리게 된다.
    if (isRequestedRef.current) return;
    isRequestedRef.current = true;

    deleteMutation.mutate(
      { postId },
      {
        onError: () => {
          isRequestedRef.current = false;
          onError();
        },
        onSuccess: () => {
          queryClient.removeQueries({ queryKey: getPostDetailQueryKey(postId) });
          void queryClient.invalidateQueries({ queryKey: getPostListQueryKey() });
          onSuccess();
        },
      },
    );
  };

  return {
    deletePost,
    isPostDeleting: deleteMutation.isPending,
  };
};
