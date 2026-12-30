import { useGetMe } from '@/entities/user/api/use-get-me';
import { startGoogleLogin } from '@/entities/user/lib/start-google-login';

export const useEnsureLoggedIn = () => {
  const { data: me, isPending } = useGetMe();

  return () => {
    if (me) return true;
    if (!isPending) startGoogleLogin();

    return false;
  };
};
