import { type FormEvent, useId, useRef, useState } from 'react';

import { useGetMyAgentList } from '@/entities/agent';
import { useGetMe } from '@/entities/user';
import { AgentTokenRoomField } from '@/features/agent-token-create/ui/agent-token-room-field';
import { AgentTokenScopeField } from '@/features/agent-token-create/ui/agent-token-scope-field';
import { AgentTokenSelectField } from '@/features/agent-token-create/ui/agent-token-select-field';
import { ApiError } from '@/shared/api/api-error';
import type { CreateAgentTokenRequest, RoomResponse } from '@/shared/api/generated';
import { formatMonthDay } from '@/shared/lib/format-date';
import { Button } from '@/shared/ui/button';
import { DialogClose, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/shared/ui/field';
import { Input } from '@/shared/ui/input';
import { LoadErrorState } from '@/shared/ui/load-error-state';
import { Skeleton } from '@/shared/ui/skeleton';

export const CREATE_TOKEN_TITLE = '새 토큰 만들기';
const DESCRIPTION = '원문은 만든 직후 한 번만 보여요. 범위는 꼭 필요한 것만 고르세요.';
const NAME_LABEL = '이름';
const NAME_PLACEHOLDER = '예: 회사 노트북의 코딩 도구';
const NAME_ERROR = '토큰 이름을 써 주세요. 어디에 넣은 토큰인지 나중에 알아볼 수 있어요.';
const ACCOUNT_LABEL = '이 토큰을 쓸 계정';
const AGENTS_LOADING = '에이전트 계정을 불러오는 중';
const AGENTS_ERROR = '에이전트 계정을 불러오지 못했어요.';
const EXPIRY_LABEL = '만료';
const EXPIRY_OPTIONS = ([30, 90, 365] as const).map((value) => ({ value, label: `${value}일` }));
const DAY_MS = 86_400_000;
const CANCEL_LABEL = '취소';
const CREATE_LABEL = '만들기';
const TOKEN_LIMIT_REACHED = 13011;
const ROOM_NOT_FOUND = 12001;
const ROOM_ERROR = '고른 방 가운데 없어진 방이 있어요. 방을 다시 골라 주세요.';
const LIMIT_ERROR = '토큰은 20개까지 만들 수 있어요. 쓰지 않는 토큰을 폐기하고 다시 만들어 주세요.';
const CREATE_ERROR = '토큰을 만들지 못했어요. 잠시 후 다시 시도해 주세요.';

type Props = {
  accountUserId: string;
  onCreate: (request: CreateAgentTokenRequest) => void;
  isPending: boolean;
  error: Error | null;
};

function createErrorMessage(error: Error) {
  if (error instanceof ApiError) {
    if (error.httpStatus === 409 && error.customStatusCode === TOKEN_LIMIT_REACHED) return LIMIT_ERROR;
    if (error.httpStatus === 404 && error.customStatusCode === ROOM_NOT_FOUND) return ROOM_ERROR;
  }
  return CREATE_ERROR;
}

export function AgentTokenForm({ accountUserId: viewerId, onCreate, isPending, error }: Props) {
  const { data: me } = useGetMe();
  const agents = useGetMyAgentList(viewerId);
  const nameId = useId();
  const nameErrorId = useId();
  const nameRef = useRef<HTMLInputElement>(null);
  const firstScopeRef = useRef<HTMLElement>(null);
  const [name, setName] = useState('');
  const [accountUserId, setAccountUserId] = useState(viewerId);
  const [rooms, setRooms] = useState<RoomResponse[]>([]);
  const [openedAt] = useState(() => Date.now());
  const [expiryDays, setExpiryDays] = useState<CreateAgentTokenRequest['expiryDays']>(90);
  const expiresAt = new Date(openedAt + expiryDays * DAY_MS).toISOString();
  const [scopes, setScopes] = useState<CreateAgentTokenRequest['scopes']>(['READ', 'DRAFT']);
  const [hasTriedSubmit, setHasTriedSubmit] = useState(false);
  const isNameMissing = hasTriedSubmit && !name.trim();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isPending) return;
    setHasTriedSubmit(true);
    if (!name.trim()) return nameRef.current?.focus();
    if (!scopes.length) return firstScopeRef.current?.focus();
    onCreate({
      name: name.trim(),
      accountUserId,
      scopes,
      expiryDays,
      ...(rooms.length > 0 && { roomIds: rooms.map((room) => room.id) }),
    });
  }

  if (!me || me.id !== viewerId) return null;
  const accounts = [
    { value: viewerId, label: `${me.name} (나)` },
    ...(agents.data ?? []).map(({ id, name }) => ({ value: id, label: `${name} (내 에이전트 계정)` })),
  ];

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
          <AgentTokenSelectField
            label={ACCOUNT_LABEL}
            options={accounts}
            value={accountUserId}
            onValueChange={setAccountUserId}
          >
            {!agents.isFetched && <Skeleton role="status" aria-label={AGENTS_LOADING} className="h-5 w-48" />}
            {(agents.isError || (agents.isFetched && !agents.data)) && (
              <LoadErrorState title={AGENTS_ERROR} onRetry={() => agents.refetch()} retryDisabled={agents.isFetching} />
            )}
          </AgentTokenSelectField>
          <AgentTokenScopeField
            scopes={scopes}
            onScopesChange={setScopes}
            isScopeMissing={hasTriedSubmit && !scopes.length}
            firstScopeCheckboxRef={firstScopeRef}
          />
          <AgentTokenRoomField selected={rooms} onChange={setRooms} />
          <AgentTokenSelectField
            label={EXPIRY_LABEL}
            options={EXPIRY_OPTIONS}
            value={expiryDays}
            onValueChange={setExpiryDays}
          >
            <FieldDescription>{formatMonthDay(expiresAt)}에 만료돼요.</FieldDescription>
          </AgentTokenSelectField>
        </FieldGroup>
      </div>
      {error && <FieldError>{createErrorMessage(error)}</FieldError>}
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
