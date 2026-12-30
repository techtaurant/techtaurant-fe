import { useRecordMessageLikeApi } from '@/shared/api/generated';

type MutationOptions = NonNullable<Parameters<typeof useRecordMessageLikeApi>[0]>['mutation'];

export const getMessageLikeMutationKey = (messageId: string) => ['message-like', messageId] as const;

// 같은 메시지의 요청은 누른 순서대로 하나씩 보낸다.
export const useUpdateMessageLikeStatus = (messageId: string, options?: MutationOptions) => {
  return useRecordMessageLikeApi({
    mutation: {
      ...options,
      mutationKey: getMessageLikeMutationKey(messageId),
      scope: { id: `message-like-${messageId}` },
    },
  });
};
