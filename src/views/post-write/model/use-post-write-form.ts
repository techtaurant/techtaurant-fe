'use client';

import { useQueryClient } from '@tanstack/react-query';
import type { RefObject } from 'react';
import { useCallback, useEffect, useState } from 'react';

import { PostDetailResponseStatus } from '@/shared/api/generated';
import { toast } from '@/shared/ui/toast';
import {
  CATEGORY_REQUIRED_MESSAGE,
  CONTENT_REQUIRED_MESSAGE,
  getPublishInvalidField,
  TITLE_REQUIRED_MESSAGE,
} from '@/views/post-write/lib/get-publish-invalid-field';
import { findLeftPost } from '@/views/post-write/model/left-posts';
import type { PostDraft } from '@/views/post-write/model/post-draft';
import { EMPTY_DRAFT } from '@/views/post-write/model/post-draft';
import { useDraftIdSearchParam } from '@/views/post-write/model/use-draft-id-search-param';
import { useOpenDraftList } from '@/views/post-write/model/use-open-draft-list';
import { useOpenPostWritePublishConfirmModal } from '@/views/post-write/model/use-open-post-write-publish-confirm-modal';
import { usePostEditAction } from '@/views/post-write/model/use-post-edit-action';
import { usePostWriteAutoSave } from '@/views/post-write/model/use-post-write-auto-save';
import { changeEditingPost, useSaveDraftAction } from '@/views/post-write/model/use-save-draft-action';
import { useSavedDraft } from '@/views/post-write/model/use-saved-draft';
import { useUnsavedChangesWarning } from '@/views/post-write/model/use-unsaved-changes-warning';

type PostWriteFormRefs = {
  categoryRef: RefObject<HTMLInputElement | null>;
  contentRef: RefObject<HTMLTextAreaElement | null>;
  titleRef: RefObject<HTMLInputElement | null>;
};

export const usePostWriteForm = ({ categoryRef, contentRef, titleRef }: PostWriteFormRefs) => {
  const queryClient = useQueryClient();
  const { clearDraftId, draftId } = useDraftIdSearchParam();
  const [leftPost] = useState(() => findLeftPost(queryClient, draftId));
  const [editedDraft, setEditedDraft] = useState(leftPost?.hasUnsavedChanges ? leftPost.draft : null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(!!leftPost?.hasUnsavedChanges);
  const showDraft = useCallback((draft: PostDraft) => {
    setEditedDraft(draft);
    setHasUnsavedChanges(true);
  }, []);
  const { editPostId, savedDraft, shouldResetToNewPost } = useSavedDraft();
  const openPostWritePublishConfirmModal = useOpenPostWritePublishConfirmModal();
  const { editPost, isPostEditing } = usePostEditAction();

  const invalidFieldConfig = {
    categoryPath: { message: CATEGORY_REQUIRED_MESSAGE, ref: categoryRef },
    content: { message: CONTENT_REQUIRED_MESSAGE, ref: contentRef },
    title: { message: TITLE_REQUIRED_MESSAGE, ref: titleRef },
  };

  const isEditMode = !!editPostId;
  const restoredDraft = savedDraft && {
    categoryPath: savedDraft.category?.path ?? '',
    content: savedDraft.content,
    tags: savedDraft.tags.map(({ name }) => name),
    thumbnailAttachmentId: savedDraft.thumbnailAttachmentId ?? '',
    title: savedDraft.title,
  };
  const lastSavedAt = savedDraft?.updatedAt;
  const isPrivate = savedDraft?.status === PostDetailResponseStatus.PRIVATE;
  const draft = editedDraft ?? restoredDraft ?? EMPTY_DRAFT;
  const { categoryPath, content, tags, thumbnailAttachmentId, title } = draft;
  const { editingPostRef, isDraftSaving, publishState, saveDraft, saveDraftSilentlyOrThrow } = useSaveDraftAction({
    draft,
    editedDraft,
    leftPost,
    showDraft,
  });

  const { cancelScheduledSave, flushPendingSave } = usePostWriteAutoSave({
    draft,
    hasUnsavedChanges,
    isEnabled: !isEditMode && publishState === 'idle',
    onSaveSuccess: () => setHasUnsavedChanges(false),
    save: saveDraftSilentlyOrThrow,
  });
  useUnsavedChangesWarning(hasUnsavedChanges);
  const openDraftList = useOpenDraftList({ flushPendingSave });

  // 이미지를 올리는 동안 편집기를 떠나거나 다른 글로 옮길 수 있으므로, 올리기 시작한 글에 반영한다.
  const updateDraft = (changes: Partial<PostDraft>, editingPost = editingPostRef.current) => {
    changeEditingPost(editingPost, changes);
  };

  const handleTitleChange = (nextTitle: string) => {
    updateDraft({ title: nextTitle });
  };

  const handleContentChange = (nextContent: string) => {
    updateDraft({ content: nextContent });
  };

  const handleTagsChange = (nextTags: string[]) => {
    updateDraft({ tags: nextTags });
  };

  const handleCategoryPathChange = (nextCategoryPath: string) => {
    updateDraft({ categoryPath: nextCategoryPath });
  };

  const handleDraftSaveClick = () => {
    cancelScheduledSave();
    saveDraft(
      { categoryPath, content, tags, thumbnailAttachmentId, title },
      { onSuccess: () => setHasUnsavedChanges(false) },
    );
  };

  const focusInvalidField = () => {
    const invalidField = getPublishInvalidField({ categoryPath, content, title });

    if (!invalidField) return false;

    const { message, ref } = invalidFieldConfig[invalidField];
    toast.error(message);
    ref.current?.focus();
    return true;
  };

  const handlePublishClick = () => {
    if (focusInvalidField()) return;

    cancelScheduledSave();
    openPostWritePublishConfirmModal(editingPostRef.current);
  };

  const handlePostEditClick = () => {
    if (!editPostId || focusInvalidField()) return;

    editPost({ draft: { categoryPath, content, tags, thumbnailAttachmentId, title }, isPrivate, postId: editPostId });
  };

  const writerId = savedDraft?.author.id;
  const isPublishedPost = !!savedDraft && savedDraft.status !== PostDetailResponseStatus.DRAFT;
  useEffect(() => {
    if (editingPostRef.current.id !== draftId) return;

    editingPostRef.current.writerId ??= writerId;
    // 이미 발행된 글을 열어 고치면, 저절로 저장해 임시 저장으로 내리지 않는다.
    if (isPublishedPost) editingPostRef.current.lostResult ??= 'publish';
  }, [draftId, editingPostRef, isPublishedPost, writerId]);

  // 확인 창은 편집기를 떠난 뒤에도 남으므로, 저장하지 않은 내용이 있는지 글에 적어 둔다.
  useEffect(() => {
    editingPostRef.current.hasUnsavedChanges = hasUnsavedChanges;
  }, [draftId, editingPostRef, hasUnsavedChanges]);

  // 발행한 직후 뒤로 가 주소가 다른 글로 바뀌면, 막힌 채 남지 않게 끝난 글을 비우고 그 글을 연다.
  useEffect(() => {
    if (!editingPostRef.current.isPublished || editingPostRef.current.id === draftId) return;

    setEditedDraft(null);
    setHasUnsavedChanges(false);
  }, [draftId, editingPostRef]);

  useEffect(() => {
    if (!shouldResetToNewPost) return;

    if (editingPostRef.current.id === draftId) editingPostRef.current.id = undefined;
    clearDraftId();
  }, [clearDraftId, draftId, editingPostRef, shouldResetToNewPost]);

  return {
    categoryPath,
    content,
    editingPostRef,
    handleCategoryPathChange,
    handleContentChange,
    handleDraftSaveClick,
    handlePostEditClick,
    handlePublishClick,
    handleTagsChange,
    handleTitleChange,
    isDraftSaving,
    isEditMode,
    isPostEditing,
    isPublishing: publishState === 'publishing',
    isSaveNeeded: publishState === 'resultLost' && hasUnsavedChanges,
    lastSavedAt,
    openDraftList,
    tags,
    thumbnailAttachmentId,
    title,
    updateDraft,
  };
};
