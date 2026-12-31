import type { BrowserContext } from '@playwright/test';

import { requestApi } from './api';

export async function createMessage(
  context: BrowserContext,
  message: { roomIds: string[]; content: string },
): Promise<string> {
  const { id } = await requestApi<{ id: string }>(context, 'POST', '/api/messages', {
    ...message,
    continuedContents: [],
  });
  return id;
}

export async function createMessageReply(
  context: BrowserContext,
  { messageId, ...reply }: { messageId: string; content: string; linkId?: string },
): Promise<string> {
  const { id } = await requestApi<{ id: string }>(context, 'POST', `/api/messages/${messageId}/replies`, reply);
  return id;
}
