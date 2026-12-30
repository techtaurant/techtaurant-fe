import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';

// 지운 글을 떠났다 돌아오면 브라우저에 남은 옛 서버 응답으로 글이 다시 보인다. 화면이 사라져도 남게 조회 캐시에 적는다.
export const useDeletedPost = (postId: string) => {
  const queryClient = useQueryClient();
  const queryKey = ['deleted-post', postId];
  const { data: isDeleted = false } = useQuery<boolean>({ queryKey, queryFn: skipToken, gcTime: Infinity });

  return { isDeleted, markDeleted: () => queryClient.setQueryData(queryKey, true) };
};
