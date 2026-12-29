import { normalizeCategoryPath } from '@/entities/category/lib/category-path';
import type { CategoryResponse } from '@/shared/api/generated';

export const findCategoryByPath = (
  categories: CategoryResponse[],
  categoryPath: string,
): CategoryResponse | undefined => {
  const normalizedPath = normalizeCategoryPath(categoryPath);

  return categories.find(({ path }) => normalizeCategoryPath(path) === normalizedPath);
};
