'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';

import { refreshCachedMessages } from '@/entities/message';
import { refreshCachedNotifications } from '@/entities/notification';
import { getPostDetailQueryKey, useUpdatePost } from '@/entities/post-detail';
import { getDraftDetailQueryKey } from '@/entities/post-write';
import { refreshCachedPostLists } from '@/shared/api/refresh-cached-lists';
import { getPostPath } from '@/shared/config/navigation';
import { toast } from '@/shared/ui/toast';
import { buildUpdatePostRequest } from '@/views/post-write/lib/build-create-post-request';
import type { PostDraft } from '@/views/post-write/model/post-draft';

const POST_EDIT_FAILED_MESSAGE = '수정하지 못했어요. 잠시 후 다시 시도해주세요.';

type EditPostParams = {
  draft: PostDraft;
  postId: string;
};

export const usePostEditAction = () => {
  const router = useRouter();
  const queryClient = useQueryClient();

  const submittedPostId = useRef<string>(undefined);
  const updatePostMutation = useUpdatePost({ mutation: { onSuccess: () => refreshCachedNotifications(queryClient) } });

  // 이동 중에 캐시를 지우면 아직 열린 편집기가 원문을 다시 요청한다.
  useEffect(() => {
    return () => {
      const postId = submittedPostId.current;
      if (postId) queryClient.removeQueries({ queryKey: getDraftDetailQueryKey(postId), exact: true });
    };
  }, [queryClient]);

  const isPostEditing = updatePostMutation.isPending;

  const editPost = ({ draft, postId }: EditPostParams) => {
    submittedPostId.current = postId;
    updatePostMutation.mutate(
      { postId, data: buildUpdatePostRequest(draft) },
      {
        onSuccess: async () => {
          await refreshCachedMessages(queryClient);
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: getPostDetailQueryKey(postId) }),
            refreshCachedPostLists(queryClient),
          ]);
          router.replace(getPostPath(postId));
        },
        onError: () => {
          submittedPostId.current = undefined;
          toast.error(POST_EDIT_FAILED_MESSAGE);
        },
      },
    );
  };

  return { editPost, isPostEditing };
};
