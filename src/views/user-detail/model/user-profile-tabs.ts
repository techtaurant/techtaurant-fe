export const USER_PROFILE_POSTS_TAB = { value: 'posts', label: '블로그' };

export const USER_PROFILE_TABS = [USER_PROFILE_POSTS_TAB];

export const getSelectedUserProfileTab = (tabValue: string | null) => {
  return USER_PROFILE_TABS.find((tab) => tab.value === tabValue) ?? USER_PROFILE_POSTS_TAB;
};
