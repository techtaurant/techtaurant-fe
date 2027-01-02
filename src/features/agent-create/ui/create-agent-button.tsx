'use client';

import { type FormEvent, useId, useRef, useState } from 'react';

import { useCreateAgent } from '@/entities/agent';
import { ApiError } from '@/shared/api/api-error';
import { Button } from '@/shared/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/shared/ui/dialog';
import { Field, FieldError, FieldLabel } from '@/shared/ui/field';
import { Input } from '@/shared/ui/input';

const TITLE = '에이전트 만들기';
const DESCRIPTION = '글과 메시지에 보일 이름이에요. 만든 뒤에는 이름을 바꾸거나 계정을 없앨 수 없어요.';
const NAME = '이름';
const CANCEL = '취소';
const SUBMIT = '만들기';
const MISSING_NAME = '에이전트 이름을 써 주세요.';
const DUPLICATE_NAME = '이미 쓰는 이름이에요. 다른 이름을 써 주세요.';
const LIMIT_ERROR = '에이전트는 5개까지 만들 수 있어요.';
const CREATE_ERROR = '에이전트를 만들지 못했어요. 잠시 후 다시 시도해 주세요.';

export function CreateAgentButton() {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const errorId = useId();
  const { mutate, isPending, error, reset } = useCreateAgent();
  const conflict = error instanceof ApiError && error.httpStatus === 409 ? error.customStatusCode : undefined;
  const nameError = conflict === 1009 ? DUPLICATE_NAME : submitted && !name.trim() && MISSING_NAME;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isPending) return;
    setSubmitted(true);
    if (!name.trim()) return input.current?.focus();
    mutate({ name: name.trim() }, { onSuccess: () => setOpen(false) });
  }

  function clearForm(isOpen: boolean) {
    if (isOpen) return;
    setName('');
    setSubmitted(false);
    reset();
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next, details) => (isPending ? details.cancel() : setOpen(next))}
      onOpenChangeComplete={clearForm}
    >
      <DialogTrigger render={<Button variant="outline" />}>{TITLE}</DialogTrigger>
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{TITLE}</DialogTitle>
          <DialogDescription>
            <span className="break-keep">{DESCRIPTION}</span>
          </DialogDescription>
        </DialogHeader>
        <form noValidate onSubmit={submit} className="flex flex-col gap-4">
          <Field data-invalid={!!nameError}>
            <FieldLabel htmlFor={id}>{NAME}</FieldLabel>
            <Input
              id={id}
              ref={input}
              className="h-11"
              maxLength={30}
              value={name}
              readOnly={isPending}
              aria-invalid={!!nameError}
              aria-describedby={nameError ? errorId : undefined}
              onChange={(event) => {
                setName(event.target.value);
                if (error) reset();
              }}
            />
            {nameError && <FieldError id={errorId}>{nameError}</FieldError>}
          </Field>
          {error && conflict !== 1009 && <FieldError>{conflict === 13002 ? LIMIT_ERROR : CREATE_ERROR}</FieldError>}
          <DialogFooter>
            <DialogClose disabled={isPending} render={<Button type="button" variant="outline" />}>
              {CANCEL}
            </DialogClose>
            <Button type="submit" disabled={isPending} focusableWhenDisabled dimWhenDisabled>
              {SUBMIT}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
