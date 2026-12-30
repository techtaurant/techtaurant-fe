'use client';

import Link from 'next/link';
import { type FormEvent, type ReactNode, useEffect, useId, useRef, useState } from 'react';

import { useGetOrganizationNameAvailability } from '@/entities/organization';
import { getOrganizationNameError } from '@/features/organization-edit/lib/get-organization-name-error';
import { useDebouncedValue } from '@/shared/lib/use-debounced-value';
import { Button, buttonVariants } from '@/shared/ui/button';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/shared/ui/field';
import { Input } from '@/shared/ui/input';
import { Switch } from '@/shared/ui/switch';
import { Textarea } from '@/shared/ui/textarea';

const NAME_TAKEN = '이미 사용 중인 이름이에요';
const DESCRIPTION_LIMIT = 100;
const JOIN_OPEN = '누구나 가입을 요청할 수 있어요';
const INVITE_ONLY = '초대받은 사람만 들어올 수 있어요';

export type OrganizationFormValues = { name: string; description: string; isAcceptingJoinRequests: boolean };

type Props = {
  logoField?: ReactNode;
  isLogoChanged?: boolean;
  initialValues?: OrganizationFormValues;
  excludeOrganizationId?: string;
  title: string;
  cancelHref: string;
  isSaving: boolean;
  isNameTaken: boolean;
  onSubmit: (values: OrganizationFormValues) => void;
};

export function OrganizationForm({
  title,
  cancelHref,
  isSaving,
  isNameTaken,
  onSubmit,
  logoField,
  isLogoChanged,
  initialValues,
  excludeOrganizationId,
}: Props) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<{ name: string } | null>(null);
  const [description, setDescription] = useState(initialValues?.description ?? '');
  const [isAcceptingJoinRequests, setAcceptingJoinRequests] = useState(initialValues?.isAcceptingJoinRequests ?? true);
  const [wasSubmitted, setWasSubmitted] = useState(false);

  // 지웠다가 같은 이름으로 돌아와도 마지막 타자부터 300ms를 기다린다.
  const settled = useDebouncedValue({ value: draft, delayMs: 300 });
  const isSettled = draft !== null && draft === settled;
  const name = draft?.name ?? initialValues?.name ?? '';
  const lengthError = getOrganizationNameError(name);
  const available = useGetOrganizationNameAvailability(
    isSettled && !lengthError ? name.trim() : '',
    excludeOrganizationId,
  );
  const rejected = isNameTaken && wasSubmitted && !isSaving;
  const taken = rejected || available === false;
  const error = taken ? NAME_TAKEN : isSettled && lengthError;
  const unchanged =
    !isLogoChanged &&
    initialValues &&
    name.trim() === initialValues.name &&
    description === initialValues.description &&
    isAcceptingJoinRequests === initialValues.isAcceptingJoinRequests;
  const disabled = isSaving || !!lengthError || taken || !!unchanged;

  useEffect(() => {
    if (rejected) input.current?.focus();
  }, [rejected]);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (disabled) return;
    setWasSubmitted(true);
    onSubmit({ name: name.trim(), description, isAcceptingJoinRequests });
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-6 max-md:pb-20">
      <div className="grid grid-cols-3 items-center gap-2">
        <div className="justify-self-start">
          {isSaving ? (
            <Button type="button" variant="ghost" disabled>
              취소
            </Button>
          ) : (
            <Link href={cancelHref} className={buttonVariants({ variant: 'ghost' })}>
              취소
            </Link>
          )}
        </div>
        <h1 className="justify-self-center text-lg font-bold whitespace-nowrap">{title}</h1>
        <div className="max-md:bottom-floating-above-tab-bar max-md:max-w-page-column max-md:px-page-gutter max-md:fixed max-md:inset-x-0 max-md:z-10 max-md:mx-auto md:justify-self-end">
          <Button type="submit" className="w-full" disabled={disabled}>
            저장
          </Button>
        </div>
      </div>
      <FieldGroup>
        {logoField}
        <Field data-invalid={!!error}>
          <FieldLabel htmlFor={id}>이름</FieldLabel>
          <Input
            id={id}
            ref={input}
            className="h-11"
            value={name}
            disabled={isSaving}
            aria-invalid={!!error}
            aria-describedby={error ? id + '-error' : undefined}
            onChange={(event) => {
              setDraft({ name: event.target.value });
              setWasSubmitted(false);
            }}
          />
          {error && <FieldError id={id + '-error'}>{error}</FieldError>}
        </Field>
        <Field>
          <FieldLabel htmlFor={id + '-bio'}>소개</FieldLabel>
          <Textarea
            id={id + '-bio'}
            className="min-h-28"
            maxLength={DESCRIPTION_LIMIT}
            value={description}
            disabled={isSaving}
            aria-describedby={id + '-count'}
            onChange={(event) => setDescription(event.target.value)}
          />
          <FieldDescription id={id + '-count'}>
            {description.length}/{DESCRIPTION_LIMIT}
          </FieldDescription>
        </Field>
        <Field>
          <div className="flex items-center justify-between">
            <FieldLabel htmlFor={id + '-join'}>가입 요청 받기</FieldLabel>
            <Switch
              id={id + '-join'}
              checked={isAcceptingJoinRequests}
              disabled={isSaving}
              aria-describedby={id + '-policy'}
              onCheckedChange={setAcceptingJoinRequests}
            />
          </div>
          <FieldDescription id={id + '-policy'}>{isAcceptingJoinRequests ? JOIN_OPEN : INVITE_ONLY}</FieldDescription>
        </Field>
      </FieldGroup>
    </form>
  );
}
