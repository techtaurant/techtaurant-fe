import { getGetDraftDetailApiQueryKey, useGetDraftDetailApi } from '@/shared/api/generated';

type Params = {
  postId?: string;
  refetchOnMount?: boolean | 'always';
};

export const getDraftDetailQueryKey = (postId: string) => {
  return getGetDraftDetailApiQueryKey(postId);
};

export const useGetDraftDetail = ({ postId, refetchOnMount = true }: Params) => {
  return useGetDraftDetailApi(postId ?? '', {
    query: {
      enabled: !!postId,
      refetchOnMount,
      queryKey: getDraftDetailQueryKey(postId ?? ''),
      select: (response) => response.data,
    },
  });
};
