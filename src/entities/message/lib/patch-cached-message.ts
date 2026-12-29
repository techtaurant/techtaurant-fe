import type { QueryClient } from '@tanstack/react-query';

import { getMessagesQueryKey } from '@/entities/message/api/use-get-message-replies';
import type { MessageResponse } from '@/shared/api/generated';

type MessagePatch = Partial<MessageResponse> | ((message: MessageResponse) => Partial<MessageResponse>);

export const patchCachedMessage = (queryClient: QueryClient, messageId: string, patch: MessagePatch) => {
  const messageQueries = queryClient.getQueryCache().findAll({ queryKey: getMessagesQueryKey() });

  messageQueries.forEach((query) => {
    const { data, dataUpdatedAt, isInvalidated } = query.state;
    // 화면에 없으면 열 때 어차피 다시 읽는다.
    if (isInvalidated && !query.isActive()) return;

    const patchedData = patchMessageIn(data, messageId, patch);
    if (patchedData === data) return;

    if (isInvalidated) {
      // setQueryData는 무효화 표시를 푼다. 풀린 채 다시 읽지 못하면 그사이 지운 메시지가 다시 열 때도 보인다.
      query.setState({ data: patchedData });
      return;
    }
    queryClient.setQueryData(query.queryKey, patchedData, { updatedAt: dataUpdatedAt });
  });
};

// 목록마다 메시지가 놓인 자리가 달라, 자리를 적지 않고 id가 같은 객체를 찾는다. 바뀌지 않은 부분은 받은 객체 그대로다.
const patchMessageIn = (cached: unknown, messageId: string, patch: MessagePatch): unknown => {
  if (Array.isArray(cached)) {
    const patchedItems = cached.map((item) => patchMessageIn(item, messageId, patch));
    return patchedItems.some((item, index) => item !== cached[index]) ? patchedItems : cached;
  }
  if (typeof cached !== 'object' || cached === null) return cached;
  if (isMessageWithId(cached, messageId)) {
    return { ...cached, ...(typeof patch === 'function' ? patch(cached) : patch) };
  }

  const entries = Object.entries(cached);
  const patchedEntries = entries.map(([key, value]) => [key, patchMessageIn(value, messageId, patch)] as const);
  const isPatched = patchedEntries.some(([, value], index) => value !== entries[index][1]);
  return isPatched ? Object.fromEntries(patchedEntries) : cached;
};

const isMessageWithId = (cached: object, messageId: string): cached is MessageResponse => {
  return 'id' in cached && cached.id === messageId;
};
