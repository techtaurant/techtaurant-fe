import { type BrowserContext, expect } from '@playwright/test';

import { requestApi } from './api';
import { getMyUserId } from './member';

type NewOrganization = {
  // 앞뒤 공백을 빼고 2~30자다. 대소문자만 다른 이름도 이미 있는 이름으로 본다.
  name: string;
  description?: string;
  // 보내지 않으면 가입 요청을 받는다.
  isAcceptingJoinRequests?: boolean;
};

// 로그인한 회원이 조직을 만들고 그 조직의 관리자가 된다.
export async function createOrganization(context: BrowserContext, organization: NewOrganization): Promise<string> {
  const createdOrganization = await requestApi<{ id: string }>(context, 'POST', '/api/organizations', organization);
  return createdOrganization.id;
}

export async function inviteOrganizationMember(
  adminContext: BrowserContext,
  memberContext: BrowserContext,
  organizationId: string,
) {
  await requestApi(adminContext, 'POST', `/api/organizations/${organizationId}/invites`, {
    inviteeUserIds: [await getMyUserId(memberContext)],
    role: 'MEMBER',
  });
  const invites = await requestApi(memberContext, 'GET', '/api/users/me/organization-invites');
  expect(invites).toEqual(expect.arrayContaining([expect.objectContaining({ organizationId })]));
}
