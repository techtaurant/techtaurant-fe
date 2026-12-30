import type { BrowserContext } from '@playwright/test';

import { requestApi } from './api';

// 로그인한 회원이 그 사람을 팔로우한다. 팔로우받은 사람에게는 안 읽은 알림이 하나 생긴다.
export async function followUser(context: BrowserContext, userId: string): Promise<void> {
  await requestApi(context, 'POST', `/api/users/${userId}/follow`);
}

export async function followOrganization(context: BrowserContext, organizationId: string): Promise<void> {
  await requestApi(context, 'POST', `/api/organizations/${organizationId}/follow`);
}
