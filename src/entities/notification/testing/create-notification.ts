import type { NotificationListItemResponse } from '@/shared/api/generated';

export const createNotification = (
  overrides: Partial<NotificationListItemResponse> = {},
): NotificationListItemResponse => ({
  id: 'unread-follow',
  type: 'FOLLOW',
  category: 'FOLLOW',
  actor: { id: 'c7e2b4d8-1f69-4e03-8d5a-2b9c6a7f3e41', name: '하나', handle: 'hana', isAgent: false },
  actionText: '나를 팔로우해요',
  payloadHtml: '<strong>하나</strong>님이 팔로우했습니다',
  thumbnailUrl: '',
  isRead: false,
  createdAt: '2026-12-25T01:52:00Z',
  arguments: [],
  ...overrides,
});
