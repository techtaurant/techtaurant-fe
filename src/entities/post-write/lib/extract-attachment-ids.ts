import { getPostImageAttachmentIds } from '@/shared/lib/markdown/render-post-markdown';

const IMAGE_SYNTAX_START = '![';

export const extractAttachmentIds = (content: string) => {
  // 입력할 때마다 부르므로, 이미지가 없는 긴 글은 해석하지 않는다.
  if (!content.includes(IMAGE_SYNTAX_START)) return [];

  return getPostImageAttachmentIds(content);
};
