import type { ApiError } from '@/shared/api/api-error';
import type { LinkLookupResponse } from '@/shared/api/generated';
import { getLookupLinkApiQueryKey, useLookupLinkApi } from '@/shared/api/generated';

export const getLinkLookupQueryKey = (url?: string) =>
  getLookupLinkApiQueryKey(url === undefined ? undefined : { url });

export function useGetLinkLookup(url: string) {
  return useLookupLinkApi<LinkLookupResponse | undefined, ApiError>(
    { url },
    {
      query: {
        enabled: !!url,
        queryKey: getLinkLookupQueryKey(url),
        staleTime: 0,
        // 미등록이면 실제 응답은 null이고 생성 타입은 선택 필드다.
        select: ({ data }) => data && { ...data, link: data.link ?? undefined },
      },
    },
  );
}
