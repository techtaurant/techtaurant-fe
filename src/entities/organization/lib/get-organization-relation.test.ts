import { getOrganizationRelation } from '@/entities/organization/lib/get-organization-relation';
import { createOrganization } from '@/entities/organization/testing/create-organization';

describe('나와 조직의 관계', () => {
  it.each([
    ['멤버', { viewerRole: 'MEMBER' }, 'member'],
    ['관리자', { viewerRole: 'ADMIN' }, 'member'],
    ['요청 중', { viewerJoinRequestStatus: 'PENDING' }, 'join-requested'],
    [
      '요청 뒤 초대 전용으로 바뀐 조직',
      { viewerJoinRequestStatus: 'PENDING', isAcceptingJoinRequests: false },
      'join-requested',
    ],
    ['요청 가능', { isAcceptingJoinRequests: true }, 'can-request'],
    ['초대 전용', { isAcceptingJoinRequests: false }, 'invite-only'],
  ] as const)('%s일 때 관계를 판정한다', (_, fields, expected) => {
    const organization = createOrganization(fields);

    expect(getOrganizationRelation(organization)).toBe(expected);
  });
});
