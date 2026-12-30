'use client';

import { useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';

import {
  getMessageRepostMutationKey,
  getMyRepostListQueryKey,
  type MessageResponse,
  patchCachedMessage,
  useUpdateMessageRepost,
} from '@/entities/message';
import { useEnsureLoggedIn, useGetMe } from '@/entities/user';
import { refetchWithNewRequest } from '@/shared/api/refetch-with-new-request';
import { getProfileRepostsPath } from '@/shared/config/navigation';
import { buttonVariants } from '@/shared/ui/button';
import { toast } from '@/shared/ui/toast';

const REPOSTED_MESSAGE = '내 프로필에 리포스트했어요';
const REPOST_CANCELLED_MESSAGE = '리포스트를 취소했어요';
const REPOST_FAILED_MESSAGE = '리포스트하지 못했어요. 잠시 후 다시 시도해 주세요.';
const REPOST_CANCEL_FAILED_MESSAGE = '리포스트를 취소하지 못했어요. 잠시 후 다시 시도해 주세요.';
const REPOSTED_TOAST_DURATION = 5000;

// 서버가 메시지마다 마지막으로 받은 상태다. 같은 메시지가 여러 카드에 있거나 요청하는 동안 카드가 사라져도 이어지도록 훅 밖에 둔다.
const acceptedRepostStates = new Map<string, boolean>();

export const useMessageRepost = ({ id: messageId, isReposted: isCurrentlyReposted }: MessageResponse) => {
  const queryClient = useQueryClient();
  const ensureLoggedIn = useEnsureLoggedIn();
  const { data: me } = useGetMe();

  const countPendingRequests = () => {
    return queryClient.isMutating({ mutationKey: getMessageRepostMutationKey(messageId) });
  };
  // 결과를 받은 요청도 아래의 함수가 끝날 때까지는 함께 세어진다.
  const isLastRequest = () => countPendingRequests() === 1;

  // 저장된 메시지의 상태가 실제로 바뀔 때만 수가 달라지므로, 거듭 적용해도 같다.
  const showRepostState = (isReposted: boolean) => {
    patchCachedMessage(queryClient, messageId, (message) => ({
      isReposted,
      repostCount: message.repostCount + Number(isReposted) - Number(message.isReposted),
    }));
  };

  const announceRepostState = (isReposted: boolean) => {
    if (!isReposted) {
      toast(REPOST_CANCELLED_MESSAGE);
      return;
    }
    toast.success(REPOSTED_MESSAGE, {
      duration: REPOSTED_TOAST_DURATION,
      action: me && (
        <Link
          href={getProfileRepostsPath(me.id)}
          className={buttonVariants({ variant: 'outline', size: 'sm', className: 'ml-auto' })}
        >
          보기
        </Link>
      ),
    });
  };

  const { mutate } = useUpdateMessageRepost(messageId, {
    onSuccess: (_, { isReposted }) => {
      acceptedRepostStates.set(messageId, isReposted);
      if (me) void refetchWithNewRequest(queryClient, getMyRepostListQueryKey(me.id));
      if (!isLastRequest()) return;

      // 요청하는 동안 다시 읽은 목록에는 누르기 전의 값이 들어 있을 수 있다.
      showRepostState(isReposted);
      announceRepostState(isReposted);
    },
    onError: (_, { isReposted }) => {
      if (!isLastRequest()) return;

      showRepostState(acceptedRepostStates.get(messageId) ?? false);
      toast.error(isReposted ? REPOST_FAILED_MESSAGE : REPOST_CANCEL_FAILED_MESSAGE);
    },
  });

  const toggleRepost = () => {
    if (!ensureLoggedIn()) return;

    if (countPendingRequests() === 0) acceptedRepostStates.set(messageId, isCurrentlyReposted);
    showRepostState(!isCurrentlyReposted);
    mutate({ messageId, isReposted: !isCurrentlyReposted });
  };

  return { toggleRepost };
};
