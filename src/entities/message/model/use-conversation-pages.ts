import { focusManager, type InfiniteData, type UseInfiniteQueryResult } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';

import type { ApiResponseRoomTimelineResponse } from '@/shared/api/generated';

type Conversation = UseInfiniteQueryResult<InfiniteData<ApiResponseRoomTimelineResponse>, unknown>;

export const useConversationPages = (conversation: Conversation) => {
  const { data, fetchPreviousPage, fetchNextPage, isFetching, refetch } = conversation;
  const first = data?.pages[0].data;
  const last = data?.pages.at(-1)?.data;
  const previousCursor = first?.previousCursor;
  const nextCursor = last?.nextCursor;
  const nextError = last?.hasNext && !isFetching && conversation.isFetchNextPageError;

  // 다른 쪽을 읽거나 무효화하면 Query의 오류 표시가 사라져서 방향별로 실패한 커서를 기억한다.
  const [failedPreviousCursor, setFailedPreviousCursor] = useState<string>();
  const [failedNextCursor, setFailedNextCursor] = useState(nextError ? nextCursor : undefined);
  const olderFailed = !!failedPreviousCursor && failedPreviousCursor === previousCursor;
  const newerFailed = nextError || (!!failedNextCursor && failedNextCursor === nextCursor);

  // 양쪽 끝이 한꺼번에 보여도 먼저 시작한 요청을 취소하지 않는다.
  const readOlder = useCallback(async () => {
    if (isFetching) return;
    const result = await fetchPreviousPage({ cancelRefetch: false });
    setFailedPreviousCursor(result.isFetchPreviousPageError ? previousCursor : undefined);
  }, [fetchPreviousPage, isFetching, previousCursor]);

  const readNewer = useCallback(async () => {
    if (isFetching || !last) return;
    if (nextCursor) {
      const result = await fetchNextPage({ cancelRefetch: false });
      // 끝까지 읽은 뒤의 새 글 확인은 다음 창 복귀 때도 허용한다.
      if (last.hasNext || newerFailed) setFailedNextCursor(result.isFetchNextPageError ? nextCursor : undefined);
    } else if (!first?.content.length) void refetch({ cancelRefetch: false });
  }, [fetchNextPage, first, last, isFetching, newerFailed, nextCursor, refetch]);

  useEffect(
    () =>
      focusManager.subscribe((focused) => {
        if (focused && last && !last.hasNext && !newerFailed) void readNewer();
      }),
    [last, newerFailed, readNewer],
  );

  return { readOlder, readNewer, olderFailed, newerFailed };
};
