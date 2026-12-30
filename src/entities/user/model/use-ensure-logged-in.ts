import { useGetMe } from '@/entities/user/api/use-get-me';
import { startGoogleLogin } from '@/entities/user/lib/start-google-login';
import { ApiError } from '@/shared/api/api-error';

export const useEnsureLoggedIn = () => {
  const { data: me, isPending, error } = useGetMe();

  // 내 정보 재조회가 401로 실패해도 캐시에는 이전 사용자가 남는다.
  const unauthorized = error instanceof ApiError && error.httpStatus === 401;

  return () => {
    if (me && !unauthorized) return true;
    if (!isPending) startGoogleLogin();

    return false;
  };
};
