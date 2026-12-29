import type { NotificationListItemResponse } from '@/shared/api/generated';
import { getNotificationDestination } from '@/widgets/app-shell/lib/get-notification-destination';

const POST_ID = '0b9f5c1e-3d2a-4c77-9a41-6f0e2d8b7c15';

const createCommentNotification = (): NotificationListItemResponse => ({
  id: '5a1d7e90-8c34-4b6f-b2e8-91c3f4a6d027',
  type: 'POST_COMMENT',
  category: 'REPLY',
  payloadHtml: '<strong>압록희</strong>님이 댓글을 남겼습니다.',
  actionText: '내 글에 댓글을 남겼어요',
  thumbnailUrl: '',
  isRead: false,
  createdAt: '2026-11-05T00:00:00Z',
  arguments: [
    { targetType: 'USER', targetId: 'c7e2b4d8-1f69-4e03-8d5a-2b9c6a7f3e41' },
    { targetType: 'POST', targetId: POST_ID },
  ],
});

describe('getNotificationDestination', () => {
  it('댓글 알림을 누르면 그 글의 댓글 자리로 간다', () => {
    expect(getNotificationDestination(createCommentNotification())).toBe(`/posts/${POST_ID}?target=comment`);
  });
});
