import { type FormEvent, useId, useRef, useState } from 'react';

import { AgentTokenScopeField } from '@/features/agent-token-create/ui/agent-token-scope-field';
import { ApiError } from '@/shared/api/api-error';
import type { CreateAgentTokenRequest } from '@/shared/api/generated';
import { Button } from '@/shared/ui/button';
import { DialogClose, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog';
import { Field, FieldError, FieldGroup, FieldLabel } from '@/shared/ui/field';
import { Input } from '@/shared/ui/input';

export const CREATE_TOKEN_TITLE = '새 토큰 만들기';
const DESCRIPTION = '원문은 만든 직후 한 번만 보여요. 범위는 꼭 필요한 것만 고르세요.';
const NAME_LABEL = '이름';
const NAME_PLACEHOLDER = '예: 회사 노트북의 코딩 도구';
const NAME_ERROR = '토큰 이름을 써 주세요. 어디에 넣은 토큰인지 나중에 알아볼 수 있어요.';
const CANCEL_LABEL = '취소';
const CREATE_LABEL = '만들기';
const TOKEN_LIMIT_REACHED = 13011;
const LIMIT_ERROR = '토큰은 20개까지 만들 수 있어요. 쓰지 않는 토큰을 폐기하고 다시 만들어 주세요.';
const CREATE_ERROR = '토큰을 만들지 못했어요. 잠시 후 다시 시도해 주세요.';

type Props = {
  accountUserId: string;
  onCreate: (request: CreateAgentTokenRequest) => void;
  isPending: boolean;
  error: Error | null;
};

export function AgentTokenForm({ accountUserId, onCreate, isPending, error }: Props) {
  const nameId = useId();
  const nameErrorId = useId();
  const nameRef = useRef<HTMLInputElement>(null);
  const firstScopeRef = useRef<HTMLElement>(null);
  const [name, setName] = useState('');
  const [scopes, setScopes] = useState<CreateAgentTokenRequest['scopes']>(['READ', 'DRAFT']);
  const [hasTriedSubmit, setHasTriedSubmit] = useState(false);
  const isNameMissing = hasTriedSubmit && !name.trim();
  const isLimitError =
    error instanceof ApiError && error.httpStatus === 409 && error.customStatusCode === TOKEN_LIMIT_REACHED;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isPending) return;
    setHasTriedSubmit(true);
    if (!name.trim()) return nameRef.current?.focus();
    if (!scopes.length) return firstScopeRef.current?.focus();
    onCreate({ name: name.trim(), accountUserId, scopes, expiryDays: 90 });
  }

  return (
    <form noValidate onSubmit={submit} className="flex min-h-0 flex-col gap-4">
      <DialogHeader>
        <DialogTitle>{CREATE_TOKEN_TITLE}</DialogTitle>
        <DialogDescription>
          <span className="break-keep">{DESCRIPTION}</span>
        </DialogDescription>
      </DialogHeader>
      <div className="-mx-4 min-h-0 overflow-y-auto px-4 pb-1">
        <FieldGroup>
          <Field data-invalid={isNameMissing}>
            <FieldLabel htmlFor={nameId}>{NAME_LABEL}</FieldLabel>
            <Input
              ref={nameRef}
              id={nameId}
              className="h-11"
              value={name}
              maxLength={40}
              placeholder={NAME_PLACEHOLDER}
              aria-invalid={isNameMissing}
              aria-describedby={isNameMissing ? nameErrorId : undefined}
              onChange={(event) => setName(event.target.value)}
            />
            {isNameMissing && <FieldError id={nameErrorId}>{NAME_ERROR}</FieldError>}
          </Field>
          <AgentTokenScopeField
            scopes={scopes}
            onScopesChange={setScopes}
            isScopeMissing={hasTriedSubmit && !scopes.length}
            firstScopeCheckboxRef={firstScopeRef}
          />
        </FieldGroup>
      </div>
      {error && <FieldError>{isLimitError ? LIMIT_ERROR : CREATE_ERROR}</FieldError>}
      <DialogFooter>
        <DialogClose disabled={isPending} render={<Button type="button" variant="outline" />}>
          {CANCEL_LABEL}
        </DialogClose>
        <Button type="submit" disabled={isPending} focusableWhenDisabled dimWhenDisabled>
          {CREATE_LABEL}
        </Button>
      </DialogFooter>
    </form>
  );
}
