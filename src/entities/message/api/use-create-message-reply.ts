import { useCreateMessageReplyApi } from '@/shared/api/generated';

export const useCreateMessageReply = () => {
  // 오프라인이면 보류했다가 나중에 보내지 않고 바로 실패로 알린다.
  return useCreateMessageReplyApi({ mutation: { networkMode: 'always' } });
};
