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
