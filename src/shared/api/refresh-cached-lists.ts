import type { Query, QueryClient } from '@tanstack/react-query';

import { getGetMyRoomsApiQueryKey } from '@/shared/api/generated';
import { refetchWithNewRequest } from '@/shared/api/refetch-with-new-request';

// 검색의 전체 탭 묶음에는 글, 링크, 방, 조직, 사람이 함께 담긴다.
const SEARCH_SUMMARY_URL_PATTERN = /\/open-api\/search$/;

const SERIES_DETAIL_URL_PATTERN = /\/open-api\/series\/[^/]+$/;

// 여러 글을 담은 응답의 주소다. /posts로 끝나는 공개 API는 새로 생겨도 저절로 들어오고, 주소가 다른 것은 여기에 더한다.
const POST_LIST_URL_PATTERNS = [/\/open-api\/(.+\/)?posts$/, SERIES_DETAIL_URL_PATTERN, SEARCH_SUMMARY_URL_PATTERN];

// 카테고리마다 글 수를 담아 글 목록과 함께 다시 읽는다.
const ORGANIZATION_CATEGORIES_URL_PATTERN = /\/open-api\/organizations\/[^/]+\/categories$/;
const POST_CHANGE_URL_PATTERNS = [
  ...POST_LIST_URL_PATTERNS,
  ORGANIZATION_CATEGORIES_URL_PATTERN,
  /\/open-api\/users\/[^/]+\/categories$/,
];

// 사람을 찾은 결과를 담은 응답의 주소다. 줄에 이름, 소개, 사진, 팔로워 수가 보인다.
const SEARCH_USER_LIST_URL_PATTERNS = [/\/open-api\/search\/users$/, SEARCH_SUMMARY_URL_PATTERN];

// 조직을 찾은 결과를 담은 응답의 주소다. 줄에 이름, 소개, 로고, 멤버와 팔로워 수가 보인다.
const SEARCH_ORGANIZATION_LIST_URL_PATTERNS = [/\/open-api\/search\/organizations$/, SEARCH_SUMMARY_URL_PATTERN];

// 팔로워와 팔로잉 목록의 주소다. 줄에 이름, 아이디, 사진이 보인다.
const FOLLOW_LIST_URL_PATTERNS = [/\/open-api\/users\/[^/]+\/follow(ers|ings)$/];

// 서버가 보는 사람이 차단한 사람을 빼고 주는 목록이다. 글이 바뀔 때는 다시 읽을 필요가 없는 목록도 여기에는 더한다.
const BLOCK_FILTERED_URL_PATTERNS = [...POST_CHANGE_URL_PATTERNS, ...SEARCH_USER_LIST_URL_PATTERNS];

const createUrlQueryFilters = (urlPatterns: RegExp[]) => ({
  predicate: ({ queryKey }: Query) => {
    return queryKey.some((keyPart) => {
      return typeof keyPart === 'string' && urlPatterns.some((pattern) => pattern.test(keyPart));
    });
  },
});

const refreshOrganizationInvites = async (queryClient: QueryClient) => {
  const invites = createUrlQueryFilters([/\/api\/organizations\/[^/]+\/(invites|invite-candidates)$/]);
  await queryClient.cancelQueries(invites);
  await queryClient.invalidateQueries(invites);
};

export const postListQueryFilters = createUrlQueryFilters(POST_LIST_URL_PATTERNS);

const postChangeQueryFilters = createUrlQueryFilters(POST_CHANGE_URL_PATTERNS);

export const organizationContentQueryFilters = createUrlQueryFilters([
  /\/open-api\/organizations\/[^/]+(?:\/(?:posts|series))?$/,
  ORGANIZATION_CATEGORIES_URL_PATTERN,
  SERIES_DETAIL_URL_PATTERN,
]);

// 글이 생기거나 사라지거나 제목과 글쓴이가 바뀌면 부른다. 추천이나 조회처럼 수만 바뀌는 일에는 쓰지 않는다.
export const refreshCachedPostLists = async (queryClient: QueryClient) => {
  // 첫 응답 전에는 무효화만 하면 변경 전 요청의 결과를 그대로 받는다.
  await queryClient.cancelQueries(postChangeQueryFilters);
  return queryClient.invalidateQueries(postChangeQueryFilters);
};

// 사람의 이름, 소개, 사진, 팔로워 수가 바뀌면 부른다.
export const refreshCachedSearchUserLists = (queryClient: QueryClient) => {
  void refreshOrganizationInvites(queryClient);
  return queryClient.invalidateQueries(createUrlQueryFilters(SEARCH_USER_LIST_URL_PATTERNS));
};

// 팔로우 목록에 보이는 사람의 이름, 아이디, 사진이 바뀌면 부른다.
export const refreshCachedFollowLists = (queryClient: QueryClient) => {
  return queryClient.invalidateQueries(createUrlQueryFilters(FOLLOW_LIST_URL_PATTERNS));
};

// 조직의 이름, 소개, 로고, 멤버 수, 팔로워 수가 바뀌면 부른다.
export const refreshCachedSearchOrganizationLists = (queryClient: QueryClient) => {
  return queryClient.invalidateQueries(createUrlQueryFilters(SEARCH_ORGANIZATION_LIST_URL_PATTERNS));
};

// 방에 참여하거나 나가면 전체 탭과 방 탭 모두 새 멤버 수를 읽어야 한다.
const searchRoomFilters = createUrlQueryFilters([/\/open-api\/search\/rooms$/, SEARCH_SUMMARY_URL_PATTERN]);

export const refreshCachedSearchRoomLists = async (queryClient: QueryClient) => {
  await queryClient.cancelQueries(searchRoomFilters);
  return queryClient.invalidateQueries(searchRoomFilters);
};

// 차단하거나 차단을 풀면 부른다.
export const refreshCachedBlockFilteredLists = async (queryClient: QueryClient) => {
  void refetchWithNewRequest(queryClient, getGetMyRoomsApiQueryKey());
  void refreshOrganizationInvites(queryClient);
  const requests = createUrlQueryFilters([
    /\/api\/organizations\/[^/]+\/join-requests$/,
    /\/open-api\/organizations\/[^/]+(\/members)?$/,
  ]);
  void queryClient.cancelQueries(requests).then(() => queryClient.invalidateQueries(requests));
  await queryClient.cancelQueries(postChangeQueryFilters);
  return queryClient.invalidateQueries(createUrlQueryFilters(BLOCK_FILTERED_URL_PATTERNS));
};

// 조직의 이름과 로고는 다른 멤버의 프로필에도 나온다.
export const organizationListQueryFilters = createUrlQueryFilters([
  ...SEARCH_ORGANIZATION_LIST_URL_PATTERNS,
  /\/open-api\/users\/[^/]+\/organizations$/,
  /\/open-api\/search\/posts$/,
]);

// 글 본문 줄 조회는 상세 주소 뒤에 'lines'를 붙이므로 제외한다.
export const isPostDetailQuery = ({ queryKey }: Query) =>
  queryKey.length === 1 && typeof queryKey[0] === 'string' && /\/open-api\/posts\/[^/]+$/.test(queryKey[0]);
