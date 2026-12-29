export const HOME_PATH = '/';
export const POST_LIST_PATH = '/posts';
export const SEARCH_PATH = '/search';
export const DRAFT_LIST_PATH = '/write/drafts';
export const WRITE_PATH = '/write';
export const ACTIVITY_PATH = '/activity';
export const ROOMS_PATH = '/rooms';

export const getPostPath = (postId: string) => `/posts/${postId}`;
export const getProfilePath = (userId: string) => `/users/${userId}`;
export const getRoomPath = (roomId: string) => `${ROOMS_PATH}/${roomId}`;
export const getRoomFocusPath = (roomId: string, messageId: string) =>
  `${getRoomPath(roomId)}?focus=${encodeURIComponent(messageId)}`;
export const getOrganizationPath = (organizationId: string) => `/orgs/${organizationId}`;
export const getDraftEditPath = (draftId: string) => `${WRITE_PATH}?draftId=${encodeURIComponent(draftId)}`;
export const getPostEditPath = (postId: string) => `${WRITE_PATH}?postId=${encodeURIComponent(postId)}`;
export const getSearchPath = ({ keyword }: { keyword: string }) => {
  const trimmedKeyword = keyword.trim();
  if (!trimmedKeyword) return SEARCH_PATH;

  return `${SEARCH_PATH}?query=${encodeURIComponent(trimmedKeyword)}`;
};
