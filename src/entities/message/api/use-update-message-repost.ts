import { useMutation, type UseMutationOptions } from '@tanstack/react-query';

import { cancelMessageRepostApi, repostMessageApi } from '@/shared/api/generated';

type Variables = { messageId: string; isReposted: boolean };
type MutationOptions = Pick<UseMutationOptions<unknown, unknown, Variables>, 'onSuccess' | 'onError'>;

const updateMessageRepost = ({ messageId, isReposted }: Variables) => {
  return isReposted ? repostMessageApi(messageId) : cancelMessageRepostApi(messageId);
};

export const getMessageRepostMutationKey = (messageId: string) => ['message-repost', messageId] as const;

// 올리기와 취소를 한 줄로 세워야 먼저 누른 올리기보다 취소가 먼저 닿지 않는다.
export const useUpdateMessageRepost = (messageId: string, options?: MutationOptions) => {
  return useMutation({
    ...options,
    mutationFn: updateMessageRepost,
    mutationKey: getMessageRepostMutationKey(messageId),
    scope: { id: `message-repost-${messageId}` },
  });
};
