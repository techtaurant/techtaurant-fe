'use client';

import { extractAttachmentIds, useGetTmpPreviewUrls } from '@/entities/post-write';
import type { PostDetailResponse } from '@/shared/api/generated';

type Params = {
  content: string;
  savedAttachmentUrls?: PostDetailResponse['attachmentPresignedUrls'];
  thumbnailAttachmentId: string;
};

export const usePostAttachmentPreviews = ({ content, thumbnailAttachmentId, savedAttachmentUrls = [] }: Params) => {
  const contentAttachmentIds = extractAttachmentIds(content);
  const requestedAttachmentIds = thumbnailAttachmentId
    ? [...new Set([thumbnailAttachmentId, ...contentAttachmentIds])]
    : contentAttachmentIds;

  const savedAttachmentIds = new Set(savedAttachmentUrls.map(({ attachmentId }) => attachmentId));
  const tmpAttachmentIds = requestedAttachmentIds.filter((attachmentId) => !savedAttachmentIds.has(attachmentId));

  const { data: tmpAttachmentUrls } = useGetTmpPreviewUrls({ attachmentIds: tmpAttachmentIds });

  const attachmentPreviewUrls = [...savedAttachmentUrls, ...(tmpAttachmentUrls ?? [])];
  const presignedUrlByAttachmentId = new Map(
    attachmentPreviewUrls.map(({ attachmentId, presignedUrl }) => [attachmentId, presignedUrl]),
  );

  return {
    attachmentPreviewUrls,
    thumbnailUrl: presignedUrlByAttachmentId.get(thumbnailAttachmentId),
  };
};
