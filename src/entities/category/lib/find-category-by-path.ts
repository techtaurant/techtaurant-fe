import { normalizeCategoryPath } from '@/entities/category/lib/category-path';
import type { CategoryResponse } from '@/shared/api/generated';

export const findCategoryByPath = (
  categories: CategoryResponse[],
  categoryPath: string,
): CategoryResponse | undefined => {
  const exact = categories.find(({ path }) => path === categoryPath);
  if (exact) return exact;

  // 기존 주소에서 공백을 생략했어도 어느 카테고리인지 하나로 정해질 때만 찾는다.
  const normalizedPath = normalizeCategoryPath(categoryPath);

  const candidates = categories.filter(({ path }) => normalizeCategoryPath(path) === normalizedPath);
  return candidates.length === 1 ? candidates[0] : undefined;
};
