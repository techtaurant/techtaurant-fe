import type { Query, QueryClient } from '@tanstack/react-query';

import { getMessagesQueryKey } from '@/entities/message/api/use-get-message-replies';

// 차단하거나 풀면 서버가 가리는 메시지가 달라진다. 모두 다시 읽고, 다시 읽지 못했는데 옛 내용이 남으면 안 되는 대화는 비운다.
// 차단했으면 blockedUserId를 넘겨 그 사람이 나오는 대화만 비운다. 풀었으면 넘기지 않고 떠난 대화만 비운다.
export const refreshCachedMessages = async (queryClient: QueryClient, blockedUserId?: string) => {
  const messageFilters = { queryKey: getMessagesQueryKey() };

  const refreshQuery = async (query: Query) => {
    const queryFilters = { queryKey: query.queryKey, exact: true };
    const receivedAt = query.state.dataUpdatedAt;
    await queryClient.invalidateQueries(queryFilters);

    const hasOutdatedMessages = blockedUserId ? hasUser(query.state.data, blockedUserId) : !query.isActive();
    // 떠난 대화, 요청의 실패, 끊긴 연결로 다시 읽지 못하면 무효화 표시가 남는다.
    if (query.state.isInvalidated && hasOutdatedMessages) {
      // HydrationBoundary는 더 늦게 받은 쪽을 남긴다. 비운 때를 적어 두어야 브라우저에 남은 옛 서버 응답이 다시 들어오지 않는다.
      const emptiedAt = Math.max(query.state.dataUpdatedAt, Date.now());
      query.reset();
      // 다시 읽기가 취소되면 읽기 전 상태로 돌아가므로, 읽기 전에 적는다.
      query.setState({ dataUpdatedAt: emptiedAt });
      await queryClient.refetchQueries({ ...queryFilters, type: 'active' });
    }

    // 서버의 시계가 빠르면 앞서 받은 때가 지금보다 늦을 수 있다. 새로 읽어 그때보다 일러졌으면 되돌려, 같은 서버 응답이 다시 들어오지 않게 한다.
    if (query.state.dataUpdatedAt < receivedAt) query.setState({ dataUpdatedAt: receivedAt });
  };

  // 처음 읽는 중인 조회는 무효화해도 이미 나간 요청을 기다려 옛 내용을 받는다. 먼저 취소해 새로 읽게 한다.
  await queryClient.cancelQueries(messageFilters);
  await Promise.all(queryClient.getQueryCache().findAll(messageFilters).map(refreshQuery));
};

// 쓴 사람, 답한 상대, 멘션, 글의 공동 저자처럼 사용자가 나오는 자리가 여럿이라, 자리를 적지 않고 값이 id인 곳을 찾는다.
const hasUser = (cached: unknown, userId: string) => {
  return cached !== undefined && JSON.stringify(cached).includes(`"${userId}"`);
};
