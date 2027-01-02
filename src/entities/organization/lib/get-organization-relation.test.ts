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

  it.each([
    ['멤버이면 초대가 남아도 멤버다', { viewerRole: 'MEMBER' }, 'member'],
    ['가입 요청 대기 중에도 초대가 우선이다', { viewerJoinRequestStatus: 'PENDING' }, 'invited'],
    ['가입 요청을 받는 조직에서도 초대가 우선이다', {}, 'invited'],
    ['초대 전용 조직에서 받은 초대에 답할 수 있다', { isAcceptingJoinRequests: false }, 'invited'],
  ] as const)('%s', (_, fields, expected) => {
    expect(getOrganizationRelation(createOrganization(fields), true)).toBe(expected);
  });
});
