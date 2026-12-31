import { extractAttachmentIds } from '@/entities/post-write';
import type { CreatePostRequest, CreatePostRequestStatus } from '@/shared/api/generated';
import type { PostDraft } from '@/views/post-write/model/post-draft';

export const buildUpdatePostRequest = ({ categoryPath, content, tags, thumbnailAttachmentId, title }: PostDraft) => ({
  attachmentIds: extractAttachmentIds(content),
  categoryPath,
  content,
  tags,
  title,
  ...(thumbnailAttachmentId && { thumbnailAttachmentId }),
});

export const buildCreatePostRequest = (draft: PostDraft, status: CreatePostRequestStatus): CreatePostRequest => ({
  ...buildUpdatePostRequest(draft),
  status,
});
