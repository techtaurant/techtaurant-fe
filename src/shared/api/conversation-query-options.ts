import { type InfiniteData, replaceEqualDeep } from '@tanstack/react-query';

import type { ApiResponseRoomTimelineResponse } from '@/shared/api/generated';

export const conversationQueryOptions = {
  initialPageParam: undefined as string | undefined,
  getPreviousPageParam: ({ data }: ApiResponseRoomTimelineResponse) =>
    data?.hasPrevious ? data.previousCursor : undefined,
  getNextPageParam: ({ data }: ApiResponseRoomTimelineResponse) => data?.nextCursor ?? undefined,
  staleTime: Infinity,
  refetchOnWindowFocus: false,
  structuralSharing: (previous: unknown, data: unknown) => {
    const { pages, pageParams } = data as InfiniteData<ApiResponseRoomTimelineResponse>;
    // 바로 앞 쪽에 뒤가 남았다면 빈 쪽이 끝을 알린다. 버리면 같은 커서를 계속 읽는다.
    let end = pages.length;
    while (end > 1 && pages[end - 1].data?.content.length === 0 && pages[end - 2].data?.hasNext === false) {
      end--;
    }
    if (end === pages.length) return replaceEqualDeep(previous, data);
    return replaceEqualDeep(previous, { pages: pages.slice(0, end), pageParams: pageParams.slice(0, end) });
  },
};
