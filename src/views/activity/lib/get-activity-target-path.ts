import type { NotificationArgumentResponse, NotificationListItemResponse } from '@/shared/api/generated';
import {
  AGENTS_PATH,
  getOrganizationPath,
  getPostPath,
  getProfilePath,
  getRoomFocusPath,
} from '@/shared/config/navigation';

export const getActivityTargetPath = (notification: NotificationListItemResponse, actorId: string) => {
  const findTargetId = (type: NotificationArgumentResponse['targetType']) =>
    notification.arguments.find(({ targetType }) => targetType === type)?.targetId;
  const postId = findTargetId('POST');
  const messageId = findTargetId('MESSAGE');
  const organizationId = findTargetId('ORGANIZATION');

  if (postId && notification.lineId) return `${getPostPath(postId)}?line=${encodeURIComponent(notification.lineId)}`;
  if (messageId && notification.roomId) return getRoomFocusPath(notification.roomId, messageId);
  if (findTargetId('REVIEW_DRAFT')) return `${AGENTS_PATH}#review`;
  if (postId && findTargetId('COMMENT')) return `${getPostPath(postId)}?target=comment`;
  if (postId && notification.type !== 'CONTENT_DELETED_BY_ADMIN') return getPostPath(postId);
  if (organizationId) {
    const tab = notification.type === 'ORGANIZATION_JOIN_REQUESTED' ? '?tab=requests' : '';
    return `${getOrganizationPath(organizationId)}${tab}`;
  }
  return getProfilePath(actorId);
};
