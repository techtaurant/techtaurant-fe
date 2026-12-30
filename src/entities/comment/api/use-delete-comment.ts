import { useDeleteCommentApi } from '@/shared/api/generated';

export const useDeleteComment = (onSuccess: () => void) => {
  return useDeleteCommentApi({ mutation: { onSuccess } });
};
