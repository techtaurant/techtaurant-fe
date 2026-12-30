'use client';

import { useId, useRef, useState } from 'react';

import { useEnsureLoggedIn } from '@/entities/user';
import { useCreateJoinRequest } from '@/features/organization-join-request/model/use-create-join-request';
import { Button } from '@/shared/ui/button';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/shared/ui/dialog';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/shared/ui/field';
import { Textarea } from '@/shared/ui/textarea';

const MESSAGE_LIMIT = 200;

type Props = {
  organizationId: string;
  organizationName: string;
};

export function JoinRequestButton({ organizationId, organizationName }: Props) {
  const ensureLoggedIn = useEnsureLoggedIn();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState('');
  const input = useRef<HTMLTextAreaElement>(null);
  const inputId = useId();
  const countId = useId();
  const errorId = useId();
  const tooLong = message.length > MESSAGE_LIMIT;

  const close = () => {
    setOpen(false);
    setMessage('');
  };
  const { send, isSending } = useCreateJoinRequest(organizationId, close);

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen, event) => {
        if (isSending || (nextOpen && !ensureLoggedIn())) return event.cancel();
        if (nextOpen) setOpen(true);
        else close();
      }}
    >
      <DialogTrigger
        disabled={isSending}
        render={<Button variant={open ? 'outline' : 'default'} focusableWhenDisabled />}
      >
        가입 요청
      </DialogTrigger>
      <DialogContent showCloseButton={false} initialFocus={input}>
        <DialogTitle className="wrap-anywhere break-keep">{organizationName}에 가입을 요청할까요?</DialogTitle>
        <Field data-invalid={tooLong}>
          <FieldLabel htmlFor={inputId}>관리자에게 남길 말 (선택)</FieldLabel>
          <Textarea
            ref={input}
            id={inputId}
            className="max-h-40 min-h-28"
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            readOnly={isSending}
            aria-invalid={tooLong}
            aria-describedby={tooLong ? errorId : countId}
          />
          <div className="flex items-center justify-end gap-2">
            {tooLong && <FieldError id={errorId}>{MESSAGE_LIMIT}자까지 쓸 수 있어요.</FieldError>}
            <FieldDescription id={countId}>
              {message.length}/{MESSAGE_LIMIT}
            </FieldDescription>
          </div>
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" disabled={isSending} onClick={close}>
            취소
          </Button>
          <Button disabled={isSending || tooLong} onClick={() => send(message)}>
            요청 보내기
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
