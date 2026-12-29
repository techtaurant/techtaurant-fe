import type { BrowserContext } from '@playwright/test';

import { requestApi } from './api';

type NewPost = {
  title: string;
  content: string;
  tags: string[];
  // 보내지 않으면 공개 글이다.
  status?: 'PUBLISHED' | 'PRIVATE';
  // ISO 8601 시각이다. 보내면 그때 쓴 글이 된다.
  createdAt?: string;
};

type PostLine = {
  id: string;
  lineNumber: number;
};

export async function getPostLines(context: BrowserContext, postId: string): Promise<PostLine[]> {
  const { lines } = await requestApi<{ lines: PostLine[] }>(context, 'GET', `/open-api/posts/${postId}/lines`);
  return lines;
}

export async function publishPost(context: BrowserContext, post: NewPost): Promise<string> {
  const publishedPost = await requestApi<{ id: string }>(context, 'POST', '/api/posts', {
    status: 'PUBLISHED',
    ...post,
  });
  return publishedPost.id;
}

export async function deletePost(context: BrowserContext, postId: string): Promise<void> {
  await requestApi<void>(context, 'DELETE', `/api/posts/${postId}`);
}
