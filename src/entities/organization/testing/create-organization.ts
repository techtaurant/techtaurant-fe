import type { OrganizationResponse } from '@/shared/api/generated';

type NullableKey = 'description' | 'logoUrl' | 'viewerRole' | 'viewerJoinRequestStatus';

// BE는 비어 있는 값을 null로 보내지만 스펙으로 만든 타입에는 null이 없어, 예시 값에서만 실제 응답대로 적는다.
type OrganizationExample = Omit<OrganizationResponse, NullableKey> & {
  [Key in NullableKey]: NonNullable<OrganizationResponse[Key]> | null;
};

const ORGANIZATION: OrganizationExample = {
  id: '01a2bde1-eca1-7b2e-90d1-22150c7d3917',
  name: '운영 DB 길드',
  description: null,
  logoUrl: null,
  postCount: 0,
  memberCount: 1,
  viewerRole: null,
  followerCount: 0,
  isFollowing: false,
  isAcceptingJoinRequests: true,
  viewerJoinRequestStatus: null,
};

export const createOrganization = (overrides: Partial<OrganizationExample> = {}) => {
  return { ...ORGANIZATION, ...overrides } as OrganizationResponse;
};
