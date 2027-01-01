import { useGetLinkContentsApi } from '@/shared/api/generated';

type Params = { enabled?: boolean; params: { tag?: string; size: number } };

export function useGetLinkList({ enabled = true, params }: Params) {
  return useGetLinkContentsApi(params, {
    query: { enabled, staleTime: 0, select: ({ data }) => data?.content ?? [] },
  });
}
