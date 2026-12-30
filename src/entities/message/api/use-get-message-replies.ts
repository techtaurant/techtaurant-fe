import { useGetMessageRepliesApiInfinite } from '@/shared/api/generated';

type Params = {
  enabled?: boolean;
  messageId: string;
  rootMessageId: string;
  size?: number;
};

const DEFAULT_REPLY_LIST_SIZE = 20;

export const getMessagesQueryKey = () => ['messages'] as const;

// 새 답글이 오거나 메시지를 지우면 그 대화의 조회를 한 번에 찾아 다시 읽도록 맨 위 메시지의 id를 앞에 둔다.
export const getThreadRepliesQueryKey = (rootMessageId: string) =>
  [...getMessagesQueryKey(), 'replies', rootMessageId] as const;

export const getMessageRepliesQueryKey = (rootMessageId: string, messageId: string) => {
  return [...getThreadRepliesQueryKey(rootMessageId), messageId] as const;
};

export const useGetMessageReplies = ({
  enabled = true,
  messageId,
  rootMessageId,
  size = DEFAULT_REPLY_LIST_SIZE,
}: Params) => {
  return useGetMessageRepliesApiInfinite(
    messageId,
    { size },
    {
      query: {
        enabled,
        getNextPageParam: (lastPage) => lastPage.data?.nextCursor ?? undefined,
        initialPageParam: undefined as string | undefined,
        queryKey: getMessageRepliesQueryKey(rootMessageId, messageId),
        select: (data) => data.pages.flatMap((page) => page.data?.content ?? []),
      },
    },
  );
};
