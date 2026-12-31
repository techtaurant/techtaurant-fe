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
import { toast } from '@/shared/ui/toast';

export function RevokeAgentTokenButton({ token }: { token: AgentTokenResponse }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const { revoke, isRevoking } = useRevokeAgentToken(token.id);

  const confirm = () => {
    revoke({
      onSuccess: (result) => {
        setOpen(false);
        if (result === 'alreadyRevoked') toast.info('이미 폐기한 토큰이에요.');
        else toast.success('토큰을 폐기했어요. 이 토큰으로 오는 요청은 이제 거절돼요');
      },
      onError: () => toast.error('토큰을 폐기하지 못했어요. 잠시 후 다시 시도해 주세요.'),
    });
  };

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
            <AlertDialogAction variant="destructive" disabled={isRevoking} onClick={confirm}>
              폐기
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
