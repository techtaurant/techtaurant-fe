import { getPostListQueryKey } from '@/entities/post-list/api/use-get-post-list';
import type { GetPostsByUserIdApiPublishTarget } from '@/shared/api/generated';
import { useGetPostsByUserIdApiInfinite } from '@/shared/api/generated';

type UserPostListParams = {
  publishTarget: GetPostsByUserIdApiPublishTarget;
};

type Params = {
  userId: string;
  params: UserPostListParams;
  enabled?: boolean;
};

// 글 목록의 키로 시작해, 글을 발행하거나 지운 뒤 글 목록을 다시 읽을 때 이 목록도 함께 다시 읽는다.
export const getUserPostListQueryKey = (userId: string, params: UserPostListParams) => {
  return [...getPostListQueryKey(), 'user', userId, params];
};

export const useGetUserPostList = ({ userId, params, enabled = true }: Params) => {
  return useGetPostsByUserIdApiInfinite(userId, params, {
    query: {
      enabled,
      getNextPageParam: (lastPage) => lastPage.data?.nextCursor ?? undefined,
      initialPageParam: undefined as string | undefined,
      queryKey: getUserPostListQueryKey(userId, params),
      select: (data) => data.pages.flatMap(({ data }) => data?.content ?? []),
    },
  });
};
