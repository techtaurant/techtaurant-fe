import type { BrowserContext } from '@playwright/test';

import { requestApi } from './api';
import { publishPost } from './post';

// 방은 태그다. 방 이름을 태그로 단 글을 발행하면 방이 생긴다.
export async function createRoom(context: BrowserContext, roomName: string): Promise<string> {
  const postId = await publishPost(context, {
    title: `${roomName} 방의 첫 글`,
    content: '방을 만들려고 쓴 글이에요.',
    tags: [roomName],
  });
  const { tags } = await requestApi<{ tags: { id: string }[] }>(context, 'GET', `/open-api/posts/${postId}`);
  return tags[0].id;
}
