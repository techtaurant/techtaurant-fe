import type { NotificationListItemResponse } from '@/shared/api/generated';

export const ACTIVITY_TAB_SEARCH_PARAM = 'tab';

export type ActivityTab = { value: string; label: string; category?: NotificationListItemResponse['category'] };

const ALL_ACTIVITY_TAB: ActivityTab = { value: 'all', label: '전체' };

export const ACTIVITY_TABS: readonly ActivityTab[] = [
  ALL_ACTIVITY_TAB,
  { value: 'reply', label: '답글', category: 'REPLY' },
  { value: 'mention', label: '멘션', category: 'MENTION' },
  { value: 'upvote', label: '추천', category: 'LIKE' },
  { value: 'repost', label: '리포스트', category: 'REPOST' },
  { value: 'follow', label: '팔로우', category: 'FOLLOW' },
  { value: 'org', label: '조직', category: 'ORGANIZATION' },
  { value: 'agent', label: '에이전트', category: 'AGENT' },
];

export const parseActivityTab = (tabParam: string | null) =>
  ACTIVITY_TABS.find((tab) => tab.value === tabParam) ?? ALL_ACTIVITY_TAB;
