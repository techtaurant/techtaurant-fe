import type { BrowserContext } from '@playwright/test';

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
  const invites = await requestApi<{ organizationId: string; inviteId: string }[]>(
    memberContext,
    'GET',
    '/api/users/me/organization-invites',
  );
  const invite = invites.find((item) => item.organizationId === organizationId);
  if (!invite) throw new Error('방금 보낸 조직 초대를 찾을 수 없습니다.');
  return invite.inviteId;
}

export async function addOrganizationMember(
  adminContext: BrowserContext,
  memberContext: BrowserContext,
  organizationId: string,
) {
  const inviteId = await inviteOrganizationMember(adminContext, memberContext, organizationId);
  await requestApi(memberContext, 'POST', `/api/organization-invites/${inviteId}/accept`);
}

export async function requestToJoinOrganization(context: BrowserContext, organizationId: string, message?: string) {
  await requestApi(context, 'POST', `/api/organizations/${organizationId}/join-requests`, { message });
}
