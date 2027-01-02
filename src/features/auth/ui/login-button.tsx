import { UserRound } from 'lucide-react';

import { startGoogleLogin } from '@/entities/user';
import { Button } from '@/shared/ui/legacy-button';

export function LoginButton() {
  return (
    <Button variant="primary" size="md" className="shrink-0" onClick={() => startGoogleLogin()}>
      <UserRound className="h-5 w-5" />
      로그인
    </Button>
  );
}
