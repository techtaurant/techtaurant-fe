'use client';

import { useQueryClient } from '@tanstack/react-query';

import {
  getMessageLikeMutationKey,
  MESSAGE_LIKE_STATUS,
  type MessageLikeStatus,
  type MessageResponse,
  patchCachedMessage,
  useUpdateMessageLikeStatus,
} from '@/entities/message';
import { useEnsureLoggedIn } from '@/entities/user';
import { toast } from '@/shared/ui/toast';

const REACTION_FAILED_MESSAGE = '추천하지 못했어요. 잠시 후 다시 시도해 주세요.';

const LIKE_STATUS_SCORE = { LIKE: 1, NONE: 0, DISLIKE: -1 } as const satisfies Record<MessageLikeStatus, number>;

// 서버가 메시지마다 마지막으로 받은 상태다. 같은 메시지가 여러 카드에 있거나 요청하는 동안 카드가 사라져도 이어지도록 훅 밖에 둔다.
const acceptedLikeStatuses = new Map<string, MessageLikeStatus>();

export const useMessageReaction = ({ id: messageId, likeStatus: currentLikeStatus }: MessageResponse) => {
  const queryClient = useQueryClient();
  const ensureLoggedIn = useEnsureLoggedIn();

  const countPendingRequests = () => {
    return queryClient.isMutating({ mutationKey: getMessageLikeMutationKey(messageId) });
  };
  // 결과를 받은 요청도 아래의 함수가 끝날 때까지는 함께 세어진다.
  const isLastRequest = () => countPendingRequests() === 1;

  // 점수를 저장된 메시지마다 그 메시지의 지금 상태에서 계산해, 거듭 고치거나 목록마다 값이 달라도 맞게 한다.
  const showLikeStatus = (likeStatus: MessageLikeStatus) => {
    patchCachedMessage(queryClient, messageId, (message) => ({
      likeStatus,
      likeCount: message.likeCount + LIKE_STATUS_SCORE[likeStatus] - LIKE_STATUS_SCORE[message.likeStatus],
    }));
  };

  const { mutate } = useUpdateMessageLikeStatus(messageId, {
    onSuccess: (_, { data }) => {
      acceptedLikeStatuses.set(messageId, data.likeStatus);
      // 요청하는 동안 다시 읽은 목록에는 누르기 전의 값이 들어 있을 수 있다.
      if (isLastRequest()) showLikeStatus(data.likeStatus);
    },
    onError: () => {
      if (!isLastRequest()) return;

      showLikeStatus(acceptedLikeStatuses.get(messageId) ?? MESSAGE_LIKE_STATUS.NONE);
      toast.error(REACTION_FAILED_MESSAGE);
    },
  });

  const reactToMessage = (pressedLikeStatus: MessageLikeStatus) => {
    if (!ensureLoggedIn()) return;

    if (countPendingRequests() === 0) acceptedLikeStatuses.set(messageId, currentLikeStatus);
    const nextLikeStatus = currentLikeStatus === pressedLikeStatus ? MESSAGE_LIKE_STATUS.NONE : pressedLikeStatus;
    showLikeStatus(nextLikeStatus);
    mutate({ messageId, data: { likeStatus: nextLikeStatus } });
  };

  return { reactToMessage };
};
