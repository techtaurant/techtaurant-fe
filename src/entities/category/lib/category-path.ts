const CATEGORY_SEPARATOR = '/';

export const splitCategoryPath = (categoryPath: string) => {
  return categoryPath
    .split(CATEGORY_SEPARATOR)
    .map((segment) => segment.trim())
    .filter((segment) => segment.length > 0);
};

// 첫 단계부터 자기 자신까지의 경로다. "a/b/c"는 ["a", "a/b", "a/b/c"]가 된다.
export const getCategoryAncestorPaths = (categoryPath: string) => {
  const segments = splitCategoryPath(categoryPath);

  return segments.map((_, index) => segments.slice(0, index + 1).join(CATEGORY_SEPARATOR));
};
