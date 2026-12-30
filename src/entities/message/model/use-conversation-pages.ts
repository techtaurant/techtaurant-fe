import type { InfiniteData, UseInfiniteQueryResult } from '@tanstack/react-query';
import { useCallback } from 'react';

import type { ApiResponseRoomTimelineResponse } from '@/shared/api/generated';

type Conversation = UseInfiniteQueryResult<InfiniteData<ApiResponseRoomTimelineResponse>, unknown>;

export const useConversationPages = (conversation: Conversation) => {
  const { fetchPreviousPage, fetchNextPage, isFetching } = conversation;
  // 양쪽 끝이 한꺼번에 보여도 먼저 시작한 요청을 취소하지 않는다.
  const readOlder = useCallback(() => {
    if (!isFetching) void fetchPreviousPage({ cancelRefetch: false });
  }, [fetchPreviousPage, isFetching]);
  const readNewer = useCallback(() => {
    if (!isFetching) void fetchNextPage({ cancelRefetch: false });
  }, [fetchNextPage, isFetching]);
  return { readOlder, readNewer };
};
