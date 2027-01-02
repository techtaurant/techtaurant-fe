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
  // 글쓴이가 멤버인 조직이다. 보내면 조직이 발행한 글이 된다.
  organizationId?: string;
  // "PostgreSQL/성능"처럼 단계를 나눈 경로다. 없는 카테고리는 새로 만든다.
  categoryPath?: string;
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
