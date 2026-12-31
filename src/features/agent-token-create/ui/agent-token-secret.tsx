'use client';

import { Copy, KeyRound } from 'lucide-react';
import { useEffect, useRef } from 'react';

import { Alert, AlertDescription, AlertTitle } from '@/shared/ui/alert';
import { Button } from '@/shared/ui/button';
import { DialogClose, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog';
import { InputGroup, InputGroupAddon, InputGroupButton } from '@/shared/ui/input-group';
import { toast } from '@/shared/ui/toast';

const TITLE = '토큰을 만들었어요';
const DESCRIPTION = '복사해서 MCP 클라이언트의 BUZZET_TOKEN 환경 변수에 넣어 두세요.';
const NOTICE_TITLE = '이 값은 지금 한 번만 보여요';
const NOTICE_DESCRIPTION = '다이얼로그를 닫으면 다시 볼 수 없어요. 잃어버리면 토큰을 폐기하고 새로 만들어 주세요.';
const COPY_LABEL = '토큰 원문 복사';
const COPY_TEXT = '복사';
const CLOSE_TEXT = '닫기';
const COPY_SUCCESS = '토큰을 복사했어요';
const COPY_FAILURE = '토큰을 복사하지 못했어요. 값을 길게 눌러 직접 복사해 주세요';

export function AgentTokenSecret({ secret }: { secret: string }) {
  const copyButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    copyButtonRef.current?.focus();
  }, []);

  async function copySecret() {
    try {
      await navigator.clipboard.writeText(secret);
    } catch {
      toast.error(COPY_FAILURE);
      return;
    }
    toast.success(COPY_SUCCESS);
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{TITLE}</DialogTitle>
        <DialogDescription>
          <span className="break-keep">{DESCRIPTION}</span>
        </DialogDescription>
      </DialogHeader>

      <Alert>
        <KeyRound aria-hidden />
        <AlertTitle>{NOTICE_TITLE}</AlertTitle>
        <AlertDescription>
          <span className="break-keep">{NOTICE_DESCRIPTION}</span>
        </AlertDescription>
      </Alert>

      <div className="rounded-card bg-card min-w-0 p-3">
        <InputGroup variant="composer" data-multiline="true" className="h-auto">
          <code
            data-testid="agent-token-secret"
            className="min-w-0 flex-1 self-center px-4 py-3 font-mono text-sm break-all select-all"
          >
            {secret}
          </code>
          <InputGroupAddon align="inline-end">
            <InputGroupButton
              ref={copyButtonRef}
              variant="default"
              size="sm"
              aria-label={COPY_LABEL}
              onClick={copySecret}
            >
              <Copy aria-hidden />
              {COPY_TEXT}
            </InputGroupButton>
          </InputGroupAddon>
        </InputGroup>
      </div>

      <DialogFooter>
        <DialogClose render={<Button variant="outline" />}>{CLOSE_TEXT}</DialogClose>
      </DialogFooter>
    </>
  );
}
