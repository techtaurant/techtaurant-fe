import type { BrowserContext } from '@playwright/test';

import type { CreateLinkRequest, CreateLinkResponse } from '@/shared/api/generated';

import { requestApi } from './api';

export async function registerLink(context: BrowserContext, { url, roomIds, content }: CreateLinkRequest) {
  const { link, messageId } = await requestApi<CreateLinkResponse>(context, 'POST', '/api/links', {
    url,
    roomIds: [...new Set(roomIds)],
    content,
  });
  return { linkId: link.id, messageId: messageId ?? null };
}
