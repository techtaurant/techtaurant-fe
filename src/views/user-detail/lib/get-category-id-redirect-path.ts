import { getOwnerCategoryHref } from '@/entities/category';
import type { CategoryResponse } from '@/shared/api/generated';
import { getProfilePath } from '@/shared/config/navigation';

export const getCategoryIdRedirectPath = (userId: string, categories: CategoryResponse[], categoryId: string) => {
  const profilePath = getProfilePath(userId);
  const category = categories.find(({ id }) => id === categoryId);
  return category ? getOwnerCategoryHref(profilePath, category.path) : profilePath;
};
