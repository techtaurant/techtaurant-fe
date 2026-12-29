import type { QueryClient, QueryKey } from '@tanstack/react-query';

// 첫 조회가 끝나기 전에는 invalidateQueries만으로 다시 조회하지 않고, 이미 보낸 요청의 옛 응답을 그대로 쓴다.
export const refetchWithNewRequest = async (queryClient: QueryClient, queryKey: QueryKey) => {
  await queryClient.cancelQueries({ queryKey });
  await queryClient.invalidateQueries({ queryKey });
};
