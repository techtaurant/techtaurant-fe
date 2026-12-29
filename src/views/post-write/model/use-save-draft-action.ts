'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

import { getPostListQueryKey } from '@/entities/post-list';
import type { EditingDraft } from '@/entities/post-write';
import { getDraftDetailQueryKey, getDraftListQueryKey, isAlreadyPublished, useSaveDraft } from '@/entities/post-write';
import { CreatePostRequestStatus } from '@/shared/api/generated';
import { toast } from '@/shared/ui/toast';
import { buildCreatePostRequest } from '@/views/post-write/lib/build-create-post-request';
import { closeLeftConfirms, findLeftPost, leavePost } from '@/views/post-write/model/left-posts';
import type { PostDraft } from '@/views/post-write/model/post-draft';
import { useDraftIdSearchParam } from '@/views/post-write/model/use-draft-id-search-param';
import { usePublishState } from '@/views/post-write/model/use-publish-state';

const DRAFT_SAVE_SUCCESS_MESSAGE = '임시저장했어요.';
const DRAFT_SAVE_FAILED_MESSAGE = '임시저장하지 못했어요. 잠시 후 다시 시도해주세요.';
const ALREADY_PUBLISHED_MESSAGE = '이미 발행한 글이라 임시저장할 수 없어요. 고친 내용을 반영하려면 다시 발행해주세요.';
const DRAFT_EMPTY_MESSAGE = '제목이나 본문을 입력해주세요.';

export type EditingPost = EditingDraft & {
  draft: PostDraft;
  hasUnsavedChanges?: boolean;
  // 이 글이 열려 있는 편집기에 바뀐 내용을 보여 준다.
  showDraft?: (draft: PostDraft) => void;
  writerId?: string;
};

export const changeEditingPost = (editingPost: EditingPost, changes: Partial<PostDraft>) => {
  editingPost.draft = { ...editingPost.draft, ...changes };
  editingPost.hasUnsavedChanges = true;
  editingPost.showDraft?.(editingPost.draft);
};

type Params = {
  draft: PostDraft;
  editedDraft: PostDraft | null;
  leftPost?: EditingPost;
  showDraft: (draft: PostDraft) => void;
};

export const useSaveDraftAction = ({ draft, editedDraft, leftPost, showDraft }: Params) => {
  const queryClient = useQueryClient();

  const { draftId, replaceDraftId } = useDraftIdSearchParam();
  const editingPostRef = useRef<EditingPost>(leftPost ?? { draft, id: draftId });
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
    if (!editedDraft && editingPostRef.current.id !== draftId) {
      leavePost(editingPostRef.current);
      const reopenedPost = findLeftPost(queryClient, draftId);
      editingPostRef.current = reopenedPost ?? { draft, id: draftId };
      if (reopenedPost?.hasUnsavedChanges) showDraft(reopenedPost.draft);
    } else editingPostRef.current.draft = draft;

    editingPostRef.current.showDraft = showDraft;
  }, [draft, draftId, editedDraft, queryClient, showDraft]);

  useEffect(() => () => leavePost(editingPostRef.current), []);

  useEffect(() => {
    const closeConfirms = () => closeLeftConfirms(queryClient, editingPostRef.current);
    closeConfirms();
    return queryClient.getMutationCache().subscribe(closeConfirms);
  }, [draftId, queryClient]);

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
        onError: (error) =>
          toast.error(isAlreadyPublished(error) ? ALREADY_PUBLISHED_MESSAGE : DRAFT_SAVE_FAILED_MESSAGE),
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
