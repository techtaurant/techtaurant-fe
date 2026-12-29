'use client';

import { useQueryClient } from '@tanstack/react-query';

import { refreshCachedMessages } from '@/entities/message';
import { getPostDetailQueryKey, useUpdatePost } from '@/entities/post-detail';
import { getPostListQueryKey } from '@/entities/post-list';
import { UpdatePostRequestStatus } from '@/shared/api/generated';

type Params = {
  isPrivate: boolean;
  onError: () => void;
  onSuccess: () => void;
  postId: string;
};

export const usePostDetailVisibility = ({ isPrivate, onError, onSuccess, postId }: Params) => {
  const queryClient = useQueryClient();
  const updateMutation = useUpdatePost();

  const nextStatus = isPrivate ? UpdatePostRequestStatus.PUBLISHED : UpdatePostRequestStatus.PRIVATE;

  const toggleVisibility = async () => {
    try {
      // mutate에 넘긴 콜백은 화면을 떠나면 불리지 않는다. 떠난 뒤에 바뀌어도 다시 읽도록 기다린다.
      await updateMutation.mutateAsync({ postId, data: { status: nextStatus } });
    } catch {
      onError();
      return;
    }

    void refreshCachedMessages(queryClient);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: getPostDetailQueryKey(postId) }),
      queryClient.invalidateQueries({ queryKey: getPostListQueryKey() }),
    ]);
    onSuccess();
  };

  return {
    isVisibilityUpdating: updateMutation.isPending,
    toggleVisibility,
  };
};
