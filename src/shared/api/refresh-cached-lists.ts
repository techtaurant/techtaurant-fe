import type { Query, QueryClient } from '@tanstack/react-query';

// 여러 글을 담은 응답의 주소다. /posts로 끝나는 공개 API는 새로 생겨도 저절로 들어오고, 주소가 다른 것은 여기에 더한다.
const POST_LIST_URL_PATTERNS = [/\/open-api\/(.+\/)?posts$/];

// 사람을 찾은 결과를 담은 응답의 주소다. 줄에 이름, 소개, 사진, 팔로워 수가 보인다.
const SEARCH_USER_LIST_URL_PATTERNS = [/\/open-api\/search\/users$/];

// 서버가 보는 사람이 차단한 사람을 빼고 주는 목록이다. 글이 바뀔 때는 다시 읽을 필요가 없는 목록도 여기에는 더한다.
const BLOCK_FILTERED_URL_PATTERNS = [...POST_LIST_URL_PATTERNS, ...SEARCH_USER_LIST_URL_PATTERNS];

const createUrlQueryFilters = (urlPatterns: RegExp[]) => ({
  predicate: ({ queryKey }: Query) => {
    return queryKey.some((keyPart) => {
      return typeof keyPart === 'string' && urlPatterns.some((pattern) => pattern.test(keyPart));
    });
  },
});

export const postListQueryFilters = createUrlQueryFilters(POST_LIST_URL_PATTERNS);

// 글이 생기거나 사라지거나 제목과 글쓴이가 바뀌면 부른다. 추천이나 조회처럼 수만 바뀌는 일에는 쓰지 않는다.
export const refreshCachedPostLists = (queryClient: QueryClient) => {
  return queryClient.invalidateQueries(postListQueryFilters);
};

// 사람의 이름, 소개, 사진, 팔로워 수가 바뀌면 부른다.
export const refreshCachedSearchUserLists = (queryClient: QueryClient) => {
  return queryClient.invalidateQueries(createUrlQueryFilters(SEARCH_USER_LIST_URL_PATTERNS));
};

// 차단하거나 차단을 풀면 부른다.
export const refreshCachedBlockFilteredLists = (queryClient: QueryClient) => {
  return queryClient.invalidateQueries(createUrlQueryFilters(BLOCK_FILTERED_URL_PATTERNS));
};
