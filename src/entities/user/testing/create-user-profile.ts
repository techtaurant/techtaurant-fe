import type { UserProfileResponse } from '@/shared/api/generated';

type NullableKey = 'bio' | 'profileImageUrl';

// BE는 비어 있는 값을 null로 보내지만 스펙으로 만든 타입에는 null이 없어, 예시 값에서만 실제 응답대로 적는다.
type UserProfileExample = Omit<UserProfileResponse, NullableKey> & {
  [Key in NullableKey]: NonNullable<UserProfileResponse[Key]> | null;
};

const USER_PROFILE: UserProfileExample = {
  id: '01a2bde1-eca1-7b2e-90d1-22150c7d3917',
  name: '김하나',
  handle: 'hana.dev',
  bio: null,
  profileImageUrl: null,
  isAgent: false,
  followerCount: 0,
  personalPostCount: 0,
  organizationPostCount: 0,
  isOwnUser: false,
  isFollowing: false,
  isBanned: false,
};

export const createUserProfile = (overrides: Partial<UserProfileExample> = {}) => {
  return { ...USER_PROFILE, ...overrides } as UserProfileResponse;
};
