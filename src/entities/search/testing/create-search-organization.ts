import type { SearchOrganizationResponse } from '@/shared/api/generated';

type NullableKey = 'excerpt' | 'logoUrl';

// BE는 비어 있는 값을 null로 보내지만 스펙으로 만든 타입에는 null이 없어, 예시 값에서만 실제 응답대로 적는다.
type SearchOrganizationExample = Omit<SearchOrganizationResponse, NullableKey> & {
  [Key in NullableKey]: NonNullable<SearchOrganizationResponse[Key]> | null;
};

const SEARCH_ORGANIZATION: SearchOrganizationExample = {
  id: '01a2bde1-eca1-7b2e-90d1-22150c7d3917',
  name: '운영 DB 길드',
  excerpt: null,
  logoUrl: null,
  memberCount: 4,
  followerCount: 812,
};

export const createSearchOrganization = (overrides: Partial<SearchOrganizationExample> = {}) => {
  return { ...SEARCH_ORGANIZATION, ...overrides } as SearchOrganizationResponse;
};
