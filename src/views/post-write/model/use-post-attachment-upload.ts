'use client';

import type { QueryClient } from '@tanstack/react-query';
import { useMutation } from '@tanstack/react-query';
import type { RefObject } from 'react';

import {
  ATTACHMENT_ACCEPTED_MIME_TYPES,
  ATTACHMENT_MAX_SIZE_BYTES,
  ATTACHMENT_MAX_SIZE_MEGABYTES,
  uploadAttachment,
} from '@/entities/attachment';
import { PresignedUrlRequestReferenceType } from '@/shared/api/generated';
import { toast } from '@/shared/ui/toast';
import type { PostDraft } from '@/views/post-write/model/post-draft';
import type { EditingPost } from '@/views/post-write/model/use-save-draft-action';

const UPLOAD_FAILED_MESSAGE = '이미지를 업로드하지 못했어요. 잠시 후 다시 시도해주세요.';
const TYPE_NOT_ALLOWED_MESSAGE = 'JPG, PNG, GIF, WebP, AVIF 형식만 올릴 수 있어요.';
const TOO_LARGE_MESSAGE = `이미지는 ${ATTACHMENT_MAX_SIZE_MEGABYTES}MB까지 올릴 수 있어요.`;

const ATTACHMENT_UPLOAD_MUTATION_KEY = ['upload-post-attachment'];

type UploadVariables = {
  editingPost: EditingPost;
  file: File;
  getChanges: (attachmentId: string, draft: PostDraft) => Partial<PostDraft>;
};

export const isUploadingAttachment = (queryClient: QueryClient, editingPost: EditingPost) =>
  queryClient.isMutating({
    mutationKey: ATTACHMENT_UPLOAD_MUTATION_KEY,
    predicate: ({ state }) => (state.variables as UploadVariables).editingPost === editingPost,
  }) > 0;

type Params = {
  editingPostRef: RefObject<EditingPost>;
  updateDraft: (changes: Partial<PostDraft>, editingPost: EditingPost) => void;
};

export const usePostAttachmentUpload = ({ editingPostRef, updateDraft }: Params) => {
  // mutate에 넘긴 콜백은 편집기를 떠나면 불리지 않아 올린 이미지가 알림 없이 사라진다. 그래서 여기에 둔다.
  const uploadMutation = useMutation({
    mutationKey: ATTACHMENT_UPLOAD_MUTATION_KEY,
    mutationFn: ({ file }: UploadVariables) =>
      uploadAttachment({ file, referenceType: PresignedUrlRequestReferenceType.POST }),
    onSuccess: (uploaded, { editingPost, getChanges }) => {
      if (!uploaded) return;

      updateDraft(getChanges(uploaded.attachmentId, editingPost.draft), editingPost);
    },
    onError: () => toast.error(UPLOAD_FAILED_MESSAGE),
  });

  const isUploading = uploadMutation.isPending;

  const uploadImage = (file: File, getChanges: UploadVariables['getChanges']) => {
    if (!ATTACHMENT_ACCEPTED_MIME_TYPES.includes(file.type)) {
      toast.error(TYPE_NOT_ALLOWED_MESSAGE);
      return;
    }

    if (file.size > ATTACHMENT_MAX_SIZE_BYTES) {
      toast.error(TOO_LARGE_MESSAGE);
      return;
    }

    uploadMutation.mutate({ editingPost: editingPostRef.current, file, getChanges });
  };

  return { isUploading, uploadImage };
};
