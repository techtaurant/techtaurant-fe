import type { BrowserContext } from '@playwright/test';

import { requestApi } from './api';

type NewSeries = {
  title: string;
  // 이 순서가 회차의 순서다.
  postIds: string[];
  // 만드는 사람이 멤버인 조직이다. 보내지 않으면 개인 시리즈가 된다.
  organizationId?: string;
};

export async function createSeries(
  context: BrowserContext,
  { title, postIds, organizationId }: NewSeries,
): Promise<string> {
  const createdSeries = await requestApi<{ id: string }>(context, 'POST', '/api/series', { title, organizationId });
  if (postIds.length > 0) {
    await requestApi<void>(context, 'POST', `/api/series/${createdSeries.id}/posts`, { postIds });
  }
  return createdSeries.id;
}
