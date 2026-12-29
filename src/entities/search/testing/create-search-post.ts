import type { SearchPostResponse } from '@/shared/api/generated';

type NullableKey = 'excerpt' | 'organizationName';

// BE는 비어 있는 값을 null로 보내지만 스펙으로 만든 타입에는 null이 없어, 예시 값에서만 실제 응답대로 적는다.
type SearchPostExample = Omit<SearchPostResponse, NullableKey> & {
  [Key in NullableKey]: NonNullable<SearchPostResponse[Key]> | null;
};

const SEARCH_POST: SearchPostExample = {
  id: '01a2bde1-eca1-7b2e-90d1-22150c7d3918',
  title: '커넥션 풀이 마른 날',
  excerpt: null,
  authorName: '김디비',
  organizationName: null,
  readingMinutes: 3,
};

export const createSearchPost = (overrides: Partial<SearchPostExample> = {}) => {
  return { ...SEARCH_POST, ...overrides } as SearchPostResponse;
};
