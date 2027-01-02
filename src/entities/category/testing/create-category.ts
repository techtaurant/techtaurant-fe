import type { CategoryResponse } from '@/shared/api/generated';

const CATEGORY: CategoryResponse = {
  id: '01a2bde1-eca1-7b2e-90d1-22150c7d3921',
  name: 'java',
  path: 'java',
  depth: 1,
  postCount: 0,
};

export const createCategory = (overrides: Partial<CategoryResponse> = {}): CategoryResponse => {
  return { ...CATEGORY, ...overrides };
};
