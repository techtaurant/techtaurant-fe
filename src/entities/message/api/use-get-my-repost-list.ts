import { getMessagesQueryKey } from '@/entities/message/api/use-get-message-replies';

export const getMyRepostListQueryKey = (myUserId: string) => {
  return [...getMessagesQueryKey(), 'user', myUserId, 'reposts'] as const;
};
