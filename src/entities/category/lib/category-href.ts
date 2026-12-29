export const CATEGORY_SEARCH_PARAM = 'category';

export const getOwnerCategoryHref = (ownerHref: string, categoryPath: string) => {
  return `${ownerHref}?tab=posts&${CATEGORY_SEARCH_PARAM}=${encodeURIComponent(categoryPath)}`;
};

// 지금 주소의 카테고리만 바꾸고 다른 쿼리는 그대로 둔다. 빈 경로(전체)면 카테고리를 지운다.
export const getCategoryHref = (pathname: string, currentSearchParams: URLSearchParams, categoryPath: string) => {
  const nextSearchParams = new URLSearchParams(currentSearchParams);
  if (categoryPath) nextSearchParams.set(CATEGORY_SEARCH_PARAM, categoryPath);
  else nextSearchParams.delete(CATEGORY_SEARCH_PARAM);

  const queryString = nextSearchParams.toString();
  return queryString ? `${pathname}?${queryString}` : pathname;
};
