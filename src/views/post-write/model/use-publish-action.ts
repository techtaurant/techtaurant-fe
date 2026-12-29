'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';

import { getPostListQueryKey } from '@/entities/post-list';
import { getDraftDetailQueryKey, hasDraft, useSaveDraft } from '@/entities/post-write';
import { ApiError } from '@/shared/api/api-error';
import { getPostPath } from '@/shared/config/navigation';
import { toast } from '@/shared/ui/toast';
import { buildCreatePostRequest } from '@/views/post-write/lib/build-create-post-request';
import { getPublishInvalidField, PUBLISH_REQUIRED_MESSAGES } from '@/views/post-write/lib/get-publish-invalid-field';
import type { PostVisibility } from '@/views/post-write/model/post-visibility';
import { isUploadingAttachment } from '@/views/post-write/model/use-post-attachment-upload';
import { isPublishRequested, PUBLISH_MUTATION_KEY } from '@/views/post-write/model/use-publish-state';
import type { EditingPost } from '@/views/post-write/model/use-save-draft-action';

const IMAGE_UPLOADING_MESSAGE = '이미지를 올리는 중이에요. 다 올린 뒤에 발행해주세요.';
const PUBLISH_FAILED_MESSAGE = '발행하지 못했어요. 잠시 후 다시 시도해주세요.';
const PUBLISH_RESULT_UNKNOWN_MESSAGE = '발행됐는지 확인하지 못했어요. 새 탭에서 내 글을 확인한 뒤 다시 시도해주세요.';
const UNSAVED_CHANGES_MESSAGE = ' 고친 내용은 아직 저장되지 않았어요.';
// 문장이 길고 할 일이 들어 있어, 다른 알림(3.5초)보다 오래 보여 준다.
const PUBLISH_RESULT_UNKNOWN_DURATION_MS = 8_000;

const notifyPublishFailure = ({ hasUnsavedChanges, isPublishResultUnknown }: EditingPost) => {
  if (!isPublishResultUnknown) return toast.error(PUBLISH_FAILED_MESSAGE);

  const message = `${PUBLISH_RESULT_UNKNOWN_MESSAGE}${hasUnsavedChanges ? UNSAVED_CHANGES_MESSAGE : ''}`;
  toast.error(message, { duration: PUBLISH_RESULT_UNKNOWN_DURATION_MS });
};

export const usePublishAction = (editingPost: EditingPost) => {
  const router = useRouter();
  const queryClient = useQueryClient();

  const applyPublishResult = async (publishedPostId?: string) => {
    const invalidateQueries = [queryClient.invalidateQueries({ queryKey: getPostListQueryKey() })];

    if (publishedPostId) {
      invalidateQueries.push(queryClient.invalidateQueries({ queryKey: getDraftDetailQueryKey(publishedPostId) }));
    }

    await Promise.all(invalidateQueries);

    if (!publishedPostId) return;

    router.push(getPostPath(publishedPostId));
  };

  const publishMutation = useSaveDraft({ mutationKey: PUBLISH_MUTATION_KEY, onSuccess: applyPublishResult });

  const isPublishing = publishMutation.isPending;

  const publish = (status: PostVisibility, { onSuccess }: { onSuccess?: () => void } = {}) => {
    // 발행 버튼은 다음에 그릴 때 막히므로, 그 전에 한 번 더 누른 것은 무시한다.
    if (isPublishRequested(queryClient, editingPost)) return;

    // 창을 연 뒤에도 뒤의 편집기는 바뀔 수 있으므로, 누른 순간의 내용을 다시 확인해 발행한다.
    const invalidField = getPublishInvalidField(editingPost.draft);
    if (invalidField) return toast.error(PUBLISH_REQUIRED_MESSAGES[invalidField]);
    if (isUploadingAttachment(queryClient, editingPost)) return toast.error(IMAGE_UPLOADING_MESSAGE);

    publishMutation.mutate(
      {
        data: buildCreatePostRequest(editingPost.draft, status),
        editingDraft: editingPost,
      },
      {
        onSuccess,
        onError: async (error) => {
          notifyPublishFailure(editingPost);
          // 404는 본문의 이미지를 찾지 못할 때도 온다. 글이 지워졌을 때만 새 글로 다시 발행해, 창에만 남은 내용을 잃지 않게 한다.
          const { id } = editingPost;
          const isNotFound = error instanceof ApiError && error.httpStatus === 404;
          if (id && isNotFound && !(await hasDraft(id)) && editingPost.id === id) editingPost.id = undefined;
        },
      },
    );
  };

  return { isPublishing, publish };
};
