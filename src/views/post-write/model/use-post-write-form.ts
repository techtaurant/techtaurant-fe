'use client';

import type { RefObject } from 'react';
import { useEffect, useState } from 'react';

import { PostDetailResponseStatus } from '@/shared/api/generated';
import { toast } from '@/shared/ui/toast';
import {
  CATEGORY_REQUIRED_MESSAGE,
  CONTENT_REQUIRED_MESSAGE,
  getPublishInvalidField,
  TITLE_REQUIRED_MESSAGE,
} from '@/views/post-write/lib/get-publish-invalid-field';
import type { PostDraft } from '@/views/post-write/model/post-draft';
import { EMPTY_DRAFT } from '@/views/post-write/model/post-draft';
import { useDraftIdSearchParam } from '@/views/post-write/model/use-draft-id-search-param';
import { useOpenDraftList } from '@/views/post-write/model/use-open-draft-list';
import { useOpenPostWritePublishConfirmModal } from '@/views/post-write/model/use-open-post-write-publish-confirm-modal';
import { usePostEditAction } from '@/views/post-write/model/use-post-edit-action';
import { usePostWriteAutoSave } from '@/views/post-write/model/use-post-write-auto-save';
import { useSaveDraftAction } from '@/views/post-write/model/use-save-draft-action';
import { useSavedDraft } from '@/views/post-write/model/use-saved-draft';
import { useUnsavedChangesWarning } from '@/views/post-write/model/use-unsaved-changes-warning';

type Params = {
  categoryRef: RefObject<HTMLInputElement | null>;
  contentRef: RefObject<HTMLTextAreaElement | null>;
  keepEditorOnAddressChange: (nextPostId?: string) => void;
  titleRef: RefObject<HTMLInputElement | null>;
};

export const usePostWriteForm = ({ categoryRef, contentRef, keepEditorOnAddressChange, titleRef }: Params) => {
  const [editedDraft, setEditedDraft] = useState<PostDraft | null>(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  const { clearDraftId } = useDraftIdSearchParam();
  const { editPostId, savedDraft, shouldResetToNewPost } = useSavedDraft();
  const { isDraftSaving, saveDraft, saveDraftSilentlyOrThrow } = useSaveDraftAction({ keepEditorOnAddressChange });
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

  const { cancelScheduledSave, flushPendingSave } = usePostWriteAutoSave({
    draft,
    hasUnsavedChanges,
    isEnabled: !isEditMode,
    onSaveSuccess: () => setHasUnsavedChanges(false),
    save: saveDraftSilentlyOrThrow,
  });
  useUnsavedChangesWarning(hasUnsavedChanges);
  const openDraftList = useOpenDraftList({ flushPendingSave });

  const updateDraft = (changes: Partial<PostDraft>) => {
    setEditedDraft({ categoryPath, content, tags, thumbnailAttachmentId, title, ...changes });
    setHasUnsavedChanges(true);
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

  const handleThumbnailChange = (nextThumbnailAttachmentId: string) => {
    updateDraft({ thumbnailAttachmentId: nextThumbnailAttachmentId });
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
    openPostWritePublishConfirmModal({ categoryPath, content, tags, thumbnailAttachmentId, title });
  };

  const handlePostEditClick = () => {
    if (!editPostId || focusInvalidField()) return;

    editPost({ draft: { categoryPath, content, tags, thumbnailAttachmentId, title }, isPrivate, postId: editPostId });
  };

  useEffect(() => {
    if (!shouldResetToNewPost) return;

    // 사용자가 다른 글로 옮긴 것이 아니라 열던 글이 없어진 것이므로 쓰던 내용을 남긴다.
    keepEditorOnAddressChange();
    clearDraftId();
  }, [clearDraftId, keepEditorOnAddressChange, shouldResetToNewPost]);

  return {
    categoryPath,
    content,
    handleCategoryPathChange,
    handleContentChange,
    handleDraftSaveClick,
    handlePostEditClick,
    handlePublishClick,
    handleTagsChange,
    handleThumbnailChange,
    handleTitleChange,
    isDraftSaving,
    isEditMode,
    isPostEditing,
    lastSavedAt,
    openDraftList,
    tags,
    thumbnailAttachmentId,
    title,
  };
};
