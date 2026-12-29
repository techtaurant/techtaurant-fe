'use client';

import { type FormEvent, type ReactNode, type RefObject, useId, useState } from 'react';

import { getProfileNameError, PROFILE_NAME_MAX_LENGTH } from '@/features/profile-edit/lib/get-profile-name-error';
import { getProfileChanges, type ProfileChanges } from '@/features/profile-edit/model/use-update-my-profile';
import { Button } from '@/shared/ui/button';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/shared/ui/field';
import { Input } from '@/shared/ui/input';
import { Textarea } from '@/shared/ui/textarea';

const PROFILE_BIO_MAX_LENGTH = 160;
const NAME_TAKEN_MESSAGE = '이미 사용 중인 이름이에요.';

type Props = {
  title: ReactNode;
  savedName: string;
  savedBio: string;
  nameInputRef: RefObject<HTMLInputElement | null>;
  isSaving: boolean;
  isNameTaken: boolean;
  onNameChange: () => void;
  onSave: (changes: ProfileChanges) => void;
  onClose: () => void;
};

export function ProfileEditForm({
  title,
  savedName,
  savedBio,
  nameInputRef,
  isSaving,
  isNameTaken,
  onNameChange,
  onSave,
  onClose,
}: Props) {
  // 창이 열린 동안 내 정보를 다시 읽어도, 견주는 값은 창을 열 때의 값이다.
  const [initialProfile] = useState({ name: savedName.trim(), bio: savedBio.trim() });
  const [nameDraft, setNameDraft] = useState(savedName);
  const [bioDraft, setBioDraft] = useState(savedBio);
  const nameInputId = useId();
  const nameErrorId = useId();
  const bioInputId = useId();
  const bioCountId = useId();

  const trimmedName = nameDraft.trim();
  const invalidNameMessage = getProfileNameError(trimmedName, initialProfile.name);
  const nameError = invalidNameMessage ?? (isNameTaken ? NAME_TAKEN_MESSAGE : null);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (invalidNameMessage || isSaving) return;

    const changes = getProfileChanges(initialProfile, { name: trimmedName, bio: bioDraft.trim() });
    if (Object.keys(changes).length === 0) onClose();
    else onSave(changes);
  };

  return (
    <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-6">
      <div className="grid grid-cols-3 items-center gap-2">
        <Button variant="ghost" className="justify-self-start" disabled={isSaving} onClick={onClose}>
          취소
        </Button>
        <div className="justify-self-center">{title}</div>
        <Button type="submit" className="justify-self-end" disabled={invalidNameMessage !== null || isSaving}>
          저장
        </Button>
      </div>
      <FieldGroup>
        <Field data-invalid={nameError !== null}>
          <FieldLabel htmlFor={nameInputId}>이름</FieldLabel>
          <Input
            id={nameInputId}
            ref={nameInputRef}
            value={nameDraft}
            onChange={(event) => {
              setNameDraft(event.target.value);
              onNameChange();
            }}
            maxLength={PROFILE_NAME_MAX_LENGTH}
            readOnly={isSaving}
            autoComplete="nickname"
            aria-invalid={nameError !== null}
            aria-describedby={nameError ? nameErrorId : undefined}
            className="h-11"
          />
          {nameError && <FieldError id={nameErrorId}>{nameError}</FieldError>}
        </Field>
        <Field>
          <FieldLabel htmlFor={bioInputId}>소개</FieldLabel>
          <Textarea
            id={bioInputId}
            value={bioDraft}
            onChange={(event) => setBioDraft(event.target.value)}
            maxLength={PROFILE_BIO_MAX_LENGTH}
            readOnly={isSaving}
            aria-describedby={bioCountId}
            className="min-h-28"
          />
          <FieldDescription id={bioCountId}>
            {bioDraft.length}/{PROFILE_BIO_MAX_LENGTH}
          </FieldDescription>
        </Field>
      </FieldGroup>
    </form>
  );
}
