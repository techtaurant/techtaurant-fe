'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';

import { getPostListQueryKey } from '@/entities/post-list';
import { getDraftDetailQueryKey, isDeletedDraft, PublishPostponedError, useSaveDraft } from '@/entities/post-write';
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
const SAVE_PENDING_MESSAGE = '앞선 저장이 끝나지 않아 발행하지 못했어요. 잠시 후 다시 시도해주세요.';
const SAVE_RESULT_UNKNOWN_MESSAGE =
  '앞서 저장됐는지 확인하지 못해 발행하지 않았어요. 임시저장 목록을 확인한 뒤 다시 시도해주세요.';
const PUBLISH_RESULT_UNKNOWN_MESSAGE = '발행됐는지 확인하지 못했어요. 새 탭에서 내 글을 확인한 뒤 다시 시도해주세요.';
const UNSAVED_CHANGES_MESSAGE = ' 고친 내용은 아직 저장되지 않았어요.';
// 문장이 길고 할 일이 들어 있어, 다른 알림(3.5초)보다 오래 보여 준다.
const LONG_MESSAGE_DURATION_MS = 8_000;

const getPublishFailedMessage = ({ hasUnsavedChanges, lostResult }: EditingPost, error: Error) => {
  if (error instanceof PublishPostponedError)
    return error.isSavePending ? SAVE_PENDING_MESSAGE : SAVE_RESULT_UNKNOWN_MESSAGE;
  if (lostResult !== 'publish') return PUBLISH_FAILED_MESSAGE;

  return `${PUBLISH_RESULT_UNKNOWN_MESSAGE}${hasUnsavedChanges ? UNSAVED_CHANGES_MESSAGE : ''}`;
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
          const message = getPublishFailedMessage(editingPost, error);
          toast.error(message, message === PUBLISH_FAILED_MESSAGE ? undefined : { duration: LONG_MESSAGE_DURATION_MS });
          // 404는 본문의 이미지를 찾지 못할 때도 온다. 글이 지워졌을 때만 새 글로 다시 발행해, 창에만 남은 내용을 잃지 않게 한다.
          const { id, lostResult, writerId } = editingPost;
          // 다시 열 때 발행 전에 읽어 둔 상태를 보고 임시 저장으로 내리지 않게 한다.
          if (id && lostResult) queryClient.invalidateQueries({ queryKey: getDraftDetailQueryKey(id) });
          const isNotFound = error instanceof ApiError && error.httpStatus === 404;
          if (id && isNotFound && (await isDeletedDraft(id, writerId)) && editingPost.id === id)
            editingPost.id = undefined;
        },
      },
    );
  };

  return { isPublishing, publish };
};
