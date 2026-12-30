import type { ApiResponseRoomTimelineResponse } from '@/shared/api/generated';

export const conversationQueryOptions = {
  initialPageParam: undefined as string | undefined,
  getPreviousPageParam: ({ data }: ApiResponseRoomTimelineResponse) =>
    data?.hasPrevious ? data.previousCursor : undefined,
  getNextPageParam: ({ data }: ApiResponseRoomTimelineResponse) => data?.nextCursor ?? undefined,
  staleTime: Infinity,
};
