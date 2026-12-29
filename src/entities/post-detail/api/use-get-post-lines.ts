import { getPostDetailQueryKey } from '@/entities/post-detail/api/use-get-post-detail';
import { useGetPostLinesApi } from '@/shared/api/generated';

export const getPostLinesQueryKey = (postId: string) => {
  return [...getPostDetailQueryKey(postId), 'lines'] as const;
};

export const useGetPostLines = (postId: string) => {
  return useGetPostLinesApi(postId, {
    query: {
      queryKey: getPostLinesQueryKey(postId),
      select: (response) => response.data,
    },
  });
};
