import type { QueryClient } from '@tanstack/react-query';

import { conversationQueryOptions } from '@/shared/api/conversation-query-options';
import type { CustomFetchInit } from '@/shared/api/custom-fetch';
import {
  type GetRoomMessagesApiParams,
  prefetchGetRoomMessagesApiInfiniteQuery,
  useGetRoomMessagesApiInfinite,
} from '@/shared/api/generated';

type Params = { roomId: string; params?: Omit<GetRoomMessagesApiParams, 'cursor'>; options?: CustomFetchInit };

export const getRoomMessagesQueryKey = (roomId: string, params?: Params['params']) =>
  ['messages', 'room', roomId, params] as const;

const queryOptions = ({ roomId, params, options }: Params) => ({
  request: options,
  query: { ...conversationQueryOptions, queryKey: getRoomMessagesQueryKey(roomId, params) },
});

export const useGetRoomMessages = (args: Params) =>
  useGetRoomMessagesApiInfinite(args.roomId, args.params, queryOptions(args));

export const prefetchGetRoomMessages = (client: QueryClient, args: Params) =>
  prefetchGetRoomMessagesApiInfiniteQuery(client, args.roomId, args.params, queryOptions(args));
