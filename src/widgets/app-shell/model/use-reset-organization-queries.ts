import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { useGetMe } from '@/entities/user';
import { ApiError } from '@/shared/api/api-error';
import { organizationContentQueryFilters } from '@/shared/api/refresh-cached-lists';

const VIEWER_QUERY_KEY = ['organization-viewer-id'] as const;

export const useResetOrganizationQueries = () => {
  const queryClient = useQueryClient();
  const { data: me, error, isSuccess } = useGetMe();
  const isLoggedOut = error instanceof ApiError && error.httpStatus === 401;
  // 글쓰기 화면을 거치면 앱 셸이 다시 만들어지므로 마지막 조회자는 글 목록과 같은 캐시에 둔다.
  const { data: previousViewerId } = useQuery<string | null>({
    queryKey: VIEWER_QUERY_KEY,
    queryFn: skipToken,
    gcTime: Infinity,
  });

  useEffect(() => {
    if (!isSuccess && !isLoggedOut) return;
    const viewerId = isLoggedOut ? null : (me?.id ?? null);
    if (previousViewerId === viewerId) return;
    queryClient.setQueryData(VIEWER_QUERY_KEY, viewerId);
    // 처음 로그인 상태를 확인할 때는 서버에서 읽어 둔 첫 쪽을 유지한다.
    if (previousViewerId !== undefined) {
      void queryClient.resetQueries(organizationContentQueryFilters);
    }
  }, [queryClient, isSuccess, isLoggedOut, me?.id, previousViewerId]);
};
