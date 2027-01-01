const CATEGORY_SEPARATOR = '/';

// 빈 단계는 건너뛰되 주소에는 저장된 단계의 공백까지 필요하다.
const getPathSegments = (categoryPath: string) =>
  categoryPath.split(CATEGORY_SEPARATOR).filter((segment) => segment.trim().length > 0);

export const splitCategoryPath = (categoryPath: string) =>
  getPathSegments(categoryPath).map((segment) => segment.trim());

// 예전에 저장한 경로에는 "java / spring"처럼 단계 앞뒤에 공백이 남아 있을 수 있다.
export const normalizeCategoryPath = (categoryPath: string) => splitCategoryPath(categoryPath).join(CATEGORY_SEPARATOR);

// 첫 단계부터 자기 자신까지의 경로다. "a/b/c"는 ["a", "a/b", "a/b/c"]가 된다.
export const getCategoryAncestorPaths = (categoryPath: string) => {
  const segments = getPathSegments(categoryPath);

  return segments.map((_, index) => segments.slice(0, index + 1).join(CATEGORY_SEPARATOR));
};
