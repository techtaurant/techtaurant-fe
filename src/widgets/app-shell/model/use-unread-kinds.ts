import { useQueryClient } from '@tanstack/react-query';
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';

import { getMyUnreadNotificationCountQueryKey, useGetMyUnreadNotificationCount } from '@/entities/notification';
import { useGetMe } from '@/entities/user';
import type { UnreadKind } from '@/widgets/app-shell/config/navigation';

// 로그인하지 않았거나 답이 오기 전이거나 조회에 실패하면 모두 false다.
export const useUnreadKinds = (): Record<UnreadKind, boolean> => {
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const { data: me } = useGetMe();
  const { data: unreadNotificationCount = 0 } = useGetMyUnreadNotificationCount({ enabled: !!me });

  // 셸은 화면을 옮겨도 남으므로 직접 다시 읽는다. 이미 읽는 중이면 그 응답을 함께 쓴다.
  useEffect(() => {
    queryClient.refetchQueries(
      { queryKey: getMyUnreadNotificationCountQueryKey(), type: 'active', stale: true },
      { cancelRefetch: false },
    );
  }, [pathname, queryClient]);

  return { activity: unreadNotificationCount > 0 };
};
