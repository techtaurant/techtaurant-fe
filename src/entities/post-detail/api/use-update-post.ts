import { useUpdatePostApi } from '@/shared/api/generated';

export const useUpdatePost = (options?: Parameters<typeof useUpdatePostApi>[0]) => {
  return useUpdatePostApi(options);
};
