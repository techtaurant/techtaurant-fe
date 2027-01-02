export const HOME_PATH = '/';
export const POST_LIST_PATH = '/posts';
export const SEARCH_PATH = '/search';
export const DRAFT_LIST_PATH = '/write/drafts';
export const WRITE_PATH = '/write';
export const ACTIVITY_PATH = '/activity';
export const AGENTS_PATH = '/agents';
export const ROOMS_PATH = '/rooms';
export const ORGANIZATION_CREATE_PATH = '/orgs/new';

export const getPostPath = (postId: string) => `/posts/${postId}`;
export const getLinkPath = (linkId: string) => `/links/${linkId}`;
export const getProfilePath = (userId: string) => `/users/${userId}`;
export const getProfileRepostsPath = (userId: string) => `${getProfilePath(userId)}?tab=reposts`;
export const getProfileTabPath = (userId: string, tab: string) => `${getProfilePath(userId)}?tab=${tab}`;
export const getRoomPath = (roomId: string) => `${ROOMS_PATH}/${roomId}`;
export const getRoomFocusPath = (roomId: string, messageId: string) =>
  `${getRoomPath(roomId)}?focus=${encodeURIComponent(messageId)}`;
export const getOrganizationPath = (organizationId: string) => `/orgs/${organizationId}`;
export const getOrganizationEditPath = (organizationId: string) => `${getOrganizationPath(organizationId)}/edit`;
export const getDraftEditPath = (draftId: string) => `${WRITE_PATH}?draftId=${encodeURIComponent(draftId)}`;
export const getPostEditPath = (postId: string) => `${WRITE_PATH}?postId=${encodeURIComponent(postId)}`;
// 전체 탭이면 tab을 넘기지 않는다. 탭 목록은 위층(views)에 있어 여기서는 글자로 받는다.
export const getSearchPath = ({ keyword, tab }: { keyword: string; tab?: string }) => {
  const trimmedKeyword = keyword.trim();
  const addressValues = [
    trimmedKeyword && `query=${encodeURIComponent(trimmedKeyword)}`,
    tab && `tab=${encodeURIComponent(tab)}`,
  ].filter(Boolean);

  return addressValues.length > 0 ? `${SEARCH_PATH}?${addressValues.join('&')}` : SEARCH_PATH;
};
