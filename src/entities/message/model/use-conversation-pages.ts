import { focusManager, type InfiniteData, type UseInfiniteQueryResult } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';

import type { ApiResponseRoomTimelineResponse } from '@/shared/api/generated';

type Conversation = UseInfiniteQueryResult<InfiniteData<ApiResponseRoomTimelineResponse>, unknown>;

export const useConversationPages = (conversation: Conversation) => {
  const { data, fetchPreviousPage, fetchNextPage, isFetching, refetch } = conversation;
  const first = data?.pages[0].data;
  const last = data?.pages.at(-1)?.data;
  // 뒤를 읽으면 Query의 이전 쪽 실패 표시가 사라진다. 실패한 커서는 직접 다시 시도할 때까지 기억한다.
  const [failedCursor, setFailedCursor] = useState<string>();
  const previousCursor = first?.previousCursor;
  const olderFailed = !!failedCursor && failedCursor === previousCursor;

  // 양쪽 끝이 한꺼번에 보여도 먼저 시작한 요청을 취소하지 않는다.
  const readOlder = useCallback(async () => {
    if (isFetching) return;
    const result = await fetchPreviousPage({ cancelRefetch: false });
    setFailedCursor(result.isFetchPreviousPageError ? previousCursor : undefined);
  }, [fetchPreviousPage, isFetching, previousCursor]);

  const readNewer = useCallback(() => {
    if (isFetching || !last) return;
    if (last.nextCursor) void fetchNextPage({ cancelRefetch: false });
    else if (!first?.content.length) void refetch({ cancelRefetch: false });
  }, [fetchNextPage, first, last, isFetching, refetch]);

  useEffect(
    () =>
      focusManager.subscribe((focused) => {
        if (focused && last && !last.hasNext) readNewer();
      }),
    [last, readNewer],
  );

  return { readOlder, readNewer, olderFailed };
};
