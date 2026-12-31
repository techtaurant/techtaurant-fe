'use client';

import { useRef, useState } from 'react';

import { useRevokeAgentToken } from '@/entities/agent-token';
import type { AgentTokenResponse } from '@/shared/api/generated';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/shared/ui/alert-dialog';
import { Button } from '@/shared/ui/button';

export function RevokeAgentTokenButton({ token }: { token: AgentTokenResponse }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const { revoke, isRevoking } = useRevokeAgentToken(token.id, () => setOpen(false));

  return (
    <>
      <Button
        ref={trigger}
        variant="outline"
        aria-label={`${token.name} 토큰 폐기`}
        disabled={isRevoking}
        onClick={() => setOpen(true)}
      >
        폐기
      </Button>
      <AlertDialog open={open} onOpenChange={(next) => !isRevoking && setOpen(next)}>
        <AlertDialogContent finalFocus={trigger}>
          <AlertDialogHeader>
            <AlertDialogTitle>토큰을 폐기할까요?</AlertDialogTitle>
            <AlertDialogDescription>
              <span className="wrap-anywhere break-keep">
                {token.name} 토큰으로 연결한 에이전트는 바로 요청이 거절되고, 폐기한 토큰은 되돌릴 수 없어요.
              </span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isRevoking}>취소</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={isRevoking}
              focusableWhenDisabled
              dimWhenDisabled
              onClick={revoke}
            >
              폐기
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
