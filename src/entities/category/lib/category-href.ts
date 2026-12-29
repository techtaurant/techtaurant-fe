export const CATEGORY_SEARCH_PARAM = 'category';

export const getOwnerCategoryHref = (ownerHref: string, categoryPath: string) => {
  return `${ownerHref}?tab=posts&${CATEGORY_SEARCH_PARAM}=${encodeURIComponent(categoryPath)}`;
};
