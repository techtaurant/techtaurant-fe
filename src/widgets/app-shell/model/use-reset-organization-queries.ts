import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

import { useGetMe } from '@/entities/user';
import { ApiError } from '@/shared/api/api-error';
import { organizationContentQueryFilters } from '@/shared/api/refresh-cached-lists';

export const useResetOrganizationQueries = () => {
  const queryClient = useQueryClient();
  const { data: me, error, isSuccess } = useGetMe();
  const isLoggedOut = error instanceof ApiError && error.httpStatus === 401;
  const previousViewerId = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    if (!isSuccess && !isLoggedOut) return;
    const viewerId = isLoggedOut ? null : (me?.id ?? null);
    // 처음 로그인 상태를 확인할 때는 서버에서 읽어 둔 첫 쪽을 유지한다.
    if (previousViewerId.current !== undefined && previousViewerId.current !== viewerId) {
      void queryClient.resetQueries(organizationContentQueryFilters);
    }
    previousViewerId.current = viewerId;
  }, [queryClient, isSuccess, isLoggedOut, me?.id]);
};
