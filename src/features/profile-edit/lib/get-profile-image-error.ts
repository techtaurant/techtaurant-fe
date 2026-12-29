import {
  ATTACHMENT_ACCEPTED_MIME_TYPES,
  ATTACHMENT_MAX_SIZE_BYTES,
  ATTACHMENT_MAX_SIZE_MEGABYTES,
} from '@/entities/attachment';

export const getProfileImageError = (file: File): string | null => {
  if (!ATTACHMENT_ACCEPTED_MIME_TYPES.includes(file.type)) return 'JPG, PNG, GIF, WebP, AVIF 형식만 올릴 수 있어요.';
  if (file.size > ATTACHMENT_MAX_SIZE_BYTES) return `이미지는 ${ATTACHMENT_MAX_SIZE_MEGABYTES}MB까지 올릴 수 있어요.`;
  return null;
};
