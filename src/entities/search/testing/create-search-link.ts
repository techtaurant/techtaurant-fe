import type { SearchLinkResponse } from '@/shared/api/generated';

export const createSearchLink = (overrides: Partial<SearchLinkResponse> = {}): SearchLinkResponse => ({
  id: 'pg-release',
  title: '새 버전의 변경 사항',
  canonicalUrl: 'https://postgresql.org/docs/18/release-18.html',
  ...overrides,
});
