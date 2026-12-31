import type { SearchUserResponse } from '@/shared/api/generated';

const SEARCH_USER = {
  user: {
    id: '01a2bde1-eca1-7b2e-90d1-22150c7d3916',
    name: '김디비',
    handle: 'dbmin',
    profileImageUrl: null,
    isAgent: false,
  },
  excerpt: null,
  followerCount: 1204,
};

// BE는 비어 있는 값을 null로 보내지만 스펙으로 만든 타입에는 null이 없어, 예시 값에서만 실제 응답대로 적는다.
export const createSearchUser = (user: Partial<SearchUserResponse['user']> = {}) => {
  return { ...SEARCH_USER, user: { ...SEARCH_USER.user, ...user } } as unknown as SearchUserResponse;
};
