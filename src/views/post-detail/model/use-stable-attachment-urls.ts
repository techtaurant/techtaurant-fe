import { useState } from 'react';

import type { PostDetailResponse } from '@/shared/api/generated';

type PostBody = Pick<PostDetailResponse, 'attachmentPresignedUrls' | 'content'>;

const NO_ATTACHMENT_URLS: PostDetailResponse['attachmentPresignedUrls'] = [];

/**
 * 글을 다시 읽을 때마다 이미지의 임시 주소가 새로 온다. 본문이 그대로인 동안 처음 받은 주소를 돌려줘,
 * 주소만 바뀐 본문을 새로 그리지 않게 한다.
 */
export const useStableAttachmentUrls = (post: PostBody | undefined) => {
  const [drawnPost, setDrawnPost] = useState(post);

  if (post && post.content !== drawnPost?.content) {
    setDrawnPost(post);
    return post.attachmentPresignedUrls;
  }

  return drawnPost?.attachmentPresignedUrls ?? NO_ATTACHMENT_URLS;
};
