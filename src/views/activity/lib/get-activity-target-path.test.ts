import { createNotification } from '@/entities/notification/testing/create-notification';
import type { NotificationListItemResponse } from '@/shared/api/generated';
import { getActivityTargetPath } from '@/views/activity/lib/get-activity-target-path';

const post = { targetType: 'POST', targetId: 'post' } as const;
const comment = { targetType: 'COMMENT', targetId: 'comment' } as const;
const message = { targetType: 'MESSAGE', targetId: 'message' } as const;
const organization = { targetType: 'ORGANIZATION', targetId: 'org' } as const;
const draft = { targetType: 'REVIEW_DRAFT', targetId: 'draft' } as const;

describe('활동의 이동 경로', () => {
  it.each<[string, Partial<NotificationListItemResponse>, string]>([
    [
      '줄이 있으면 방보다 먼저 연다',
      { arguments: [post, message], lineId: '가&b', roomId: 'room' },
      '/posts/post?line=%EA%B0%80%26b',
    ],
    ['메시지는 검토보다 먼저 연다', { arguments: [draft, message], roomId: 'room' }, '/rooms/room?focus=message'],
    ['초안은 댓글보다 먼저 연다', { arguments: [post, comment, draft] }, '/agents#review'],
    ['방이 없으면 글을 연다', { arguments: [message, post] }, '/posts/post'],
    ['방과 글이 없으면 프로필을 연다', { arguments: [message] }, '/users/actor'],
    [
      '팔로우는 행동한 사람을 연다',
      { type: 'FOLLOW', arguments: [{ targetType: 'USER', targetId: 'other' }] },
      '/users/actor',
    ],
    ['조직 초대', { type: 'ORGANIZATION_INVITE', arguments: [organization] }, '/orgs/org'],
    ['가입 승인', { type: 'ORGANIZATION_JOIN_APPROVED', arguments: [organization] }, '/orgs/org'],
    ['가입 요청', { type: 'ORGANIZATION_JOIN_REQUESTED', arguments: [organization] }, '/orgs/org?tab=requests'],
    [
      '관리자가 삭제한 글은 조직으로 간다',
      { type: 'CONTENT_DELETED_BY_ADMIN', arguments: [post, organization] },
      '/orgs/org',
    ],
    [
      '관리자가 삭제하고 조직도 없으면 프로필을 연다',
      { type: 'CONTENT_DELETED_BY_ADMIN', arguments: [post] },
      '/users/actor',
    ],
  ])('%s', (_, values, path) => {
    expect(getActivityTargetPath(createNotification(values), 'actor')).toBe(path);
  });

  it.each(['COMMENT_REPLY', 'POST_COMMENT', 'COMMENT_LIKE'] as const)('%s 알림은 글의 댓글로 간다', (type) => {
    const notification = createNotification({ type, arguments: [post, comment] });
    expect(getActivityTargetPath(notification, 'actor')).toBe('/posts/post?target=comment');
  });

  it.each(['FOLLOWER_POST', 'POST_LIKE'] as const)('%s 알림은 조직보다 글을 먼저 연다', (type) => {
    const notification = createNotification({ type, arguments: [organization, post] });
    expect(getActivityTargetPath(notification, 'actor')).toBe('/posts/post');
  });
});
