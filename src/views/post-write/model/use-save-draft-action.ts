'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

import { getPostListQueryKey } from '@/entities/post-list';
import type { EditingDraft } from '@/entities/post-write';
import { getDraftDetailQueryKey, getDraftListQueryKey, useSaveDraft } from '@/entities/post-write';
import { CreatePostRequestStatus } from '@/shared/api/generated';
import { toast } from '@/shared/ui/toast';
import { buildCreatePostRequest } from '@/views/post-write/lib/build-create-post-request';
import type { PostDraft } from '@/views/post-write/model/post-draft';
import { useDraftIdSearchParam } from '@/views/post-write/model/use-draft-id-search-param';
import { usePublishState } from '@/views/post-write/model/use-publish-state';

const DRAFT_SAVE_SUCCESS_MESSAGE = '임시저장했어요.';
const DRAFT_SAVE_FAILED_MESSAGE = '임시저장하지 못했어요. 잠시 후 다시 시도해주세요.';
const DRAFT_EMPTY_MESSAGE = '제목이나 본문을 입력해주세요.';

export type EditingPost = EditingDraft & { draft: PostDraft; hasUnsavedChanges?: boolean };

export const changeEditingPost = (editingPost: EditingPost, changes: Partial<PostDraft>) => {
  editingPost.draft = { ...editingPost.draft, ...changes };
  editingPost.isPublishResultUnknown = false;
};

export const useSaveDraftAction = (draft: PostDraft, editedDraft: PostDraft | null) => {
  const queryClient = useQueryClient();

  const { draftId, replaceDraftId } = useDraftIdSearchParam();
  const editingPostRef = useRef<EditingPost>({ draft, id: draftId });
  const saveDraftMutation = useSaveDraft();
  const publishState = usePublishState(() =>
    !editedDraft && editingPostRef.current.id !== draftId ? { id: draftId } : editingPostRef.current,
  );

  const isDraftSaving = saveDraftMutation.isPending;

  const applyDraftSaveResult = async (savedDraftId?: string) => {
    if (savedDraftId && !draftId && !editingPostRef.current.isPublished) {
      replaceDraftId(savedDraftId);
    }

    const invalidateQueries = [
      queryClient.invalidateQueries({ queryKey: getPostListQueryKey() }),
      queryClient.invalidateQueries({ queryKey: getDraftListQueryKey() }),
    ];

    if (savedDraftId) {
      invalidateQueries.push(queryClient.invalidateQueries({ queryKey: getDraftDetailQueryKey(savedDraftId) }));
    }

    await Promise.all(invalidateQueries);
  };

  // 고치던 내용은 주소만 바뀌어도 화면에 남으므로, 그 내용이 주소에 있는 다른 글에 저장되지 않게 한다.
  useEffect(() => {
    if (!editedDraft && editingPostRef.current.id !== draftId) editingPostRef.current = { draft, id: draftId };
    editingPostRef.current.draft = draft;
  }, [draft, draftId, editedDraft]);

  const isDraftEmpty = (draft: PostDraft) => !draft.title.trim() && !draft.content.trim();

  const saveDraft = (draft: PostDraft, { onSuccess }: { onSuccess?: () => void } = {}) => {
    if (isDraftEmpty(draft)) {
      toast.error(DRAFT_EMPTY_MESSAGE);
      return;
    }

    saveDraftMutation.mutate(
      {
        data: buildCreatePostRequest(draft, CreatePostRequestStatus.DRAFT),
        editingDraft: editingPostRef.current,
      },
      {
        onSuccess: async (savedDraftId) => {
          await applyDraftSaveResult(savedDraftId);
          toast.success(DRAFT_SAVE_SUCCESS_MESSAGE);
          onSuccess?.();
        },
        onError: () => toast.error(DRAFT_SAVE_FAILED_MESSAGE),
      },
    );
  };

  const saveDraftSilentlyOrThrow = async (draft: PostDraft) => {
    if (isDraftEmpty(draft)) return;

    const savedDraftId = await saveDraftMutation.mutateAsync({
      data: buildCreatePostRequest(draft, CreatePostRequestStatus.DRAFT),
      editingDraft: editingPostRef.current,
    });

    await applyDraftSaveResult(savedDraftId);
  };

  return { editingPostRef, isDraftSaving, publishState, saveDraft, saveDraftSilentlyOrThrow };
};
