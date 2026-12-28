import type { BrowserContext } from '@playwright/test';

import { requestApi } from './api';

type NewPost = {
  title: string;
  content: string;
  tags: string[];
  // ISO 8601 시각이다. 보내면 그때 쓴 글이 된다.
  createdAt?: string;
};

export async function publishPost(context: BrowserContext, post: NewPost): Promise<string> {
  const publishedPost = await requestApi<{ id: string }>(context, 'POST', '/api/posts', {
    ...post,
    status: 'PUBLISHED',
  });
  return publishedPost.id;
}
