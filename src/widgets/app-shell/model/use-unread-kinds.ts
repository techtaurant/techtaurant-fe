import { useGetMyUnreadNotificationCount } from '@/entities/notification';
import { useGetMe } from '@/entities/user';
import type { UnreadKind } from '@/widgets/app-shell/config/navigation';

// 로그인하지 않았거나 답이 오기 전이거나 조회에 실패하면 모두 false다.
export const useUnreadKinds = (): Record<UnreadKind, boolean> => {
  const { data: me } = useGetMe();
  const { data: unreadNotificationCount = 0 } = useGetMyUnreadNotificationCount({ enabled: !!me });

  return { activity: unreadNotificationCount > 0 };
};
