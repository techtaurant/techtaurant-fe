'use client';

import { type ChangeEvent, type FormEvent, type ReactNode, type RefObject, useId } from 'react';

import { getProfileHandleError, normalizeProfileHandle } from '@/features/profile-edit/lib/get-profile-handle-error';
import { getProfileNameError, PROFILE_NAME_MAX_LENGTH } from '@/features/profile-edit/lib/get-profile-name-error';
import {
  type EditableProfile,
  getProfileChanges,
  type ProfileChanges,
} from '@/features/profile-edit/model/use-update-my-profile';
import { Button } from '@/shared/ui/button';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/shared/ui/field';
import { Input } from '@/shared/ui/input';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/shared/ui/input-group';
import { Textarea } from '@/shared/ui/textarea';

const PROFILE_BIO_MAX_LENGTH = 160;
const NAME_TAKEN_MESSAGE = '이미 사용 중인 이름이에요.';

type Props = {
  title: ReactNode;
  imageField: ReactNode;
  isImageChanged: boolean;
  // 창을 열 때의 값이다. 열린 동안 내 정보를 다시 읽어도 바뀌지 않는다.
  initialProfile: EditableProfile;
  draft: EditableProfile;
  nameInputRef: RefObject<HTMLInputElement | null>;
  handleInputRef: RefObject<HTMLInputElement | null>;
  isSaving: boolean;
  isNameTaken: boolean;
  // 서버가 아이디를 거절한 이유다.
  handleRejection: string | null;
  onNameChange: (name: string) => void;
  onHandleChange: (handle: string) => void;
  onBioChange: (bio: string) => void;
  onSave: (changes: ProfileChanges) => void;
  onClose: () => void;
};

export function ProfileEditForm({
  title,
  imageField,
  isImageChanged,
  initialProfile,
  draft,
  nameInputRef,
  handleInputRef,
  isSaving,
  isNameTaken,
  handleRejection,
  onNameChange,
  onHandleChange,
  onBioChange,
  onSave,
  onClose,
}: Props) {
  const nameInputId = useId();
  const nameErrorId = useId();
  const handleInputId = useId();
  const handleRuleId = useId();
  const handleErrorId = useId();
  const bioInputId = useId();
  const bioCountId = useId();

  const invalidNameMessage = getProfileNameError(draft.name.trim(), initialProfile.name.trim());
  const nameError = invalidNameMessage ?? (isNameTaken ? NAME_TAKEN_MESSAGE : null);
  const invalidHandleMessage = draft.handle === initialProfile.handle ? null : getProfileHandleError(draft.handle);
  const handleError = invalidHandleMessage ?? handleRejection;
  const isInvalid = invalidNameMessage !== null || invalidHandleMessage !== null;

  const handleHandleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const { handle, caretPosition } = normalizeProfileHandle(input.value, input.selectionEnd ?? input.value.length);
    // React가 값을 바꾸면 커서가 끝으로 가므로, 값이 달라질 때만 여기서 먼저 바꾸고 커서를 놓는다.
    if (handle !== input.value) {
      input.value = handle;
      input.setSelectionRange(caretPosition, caretPosition);
    }
    onHandleChange(handle);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isInvalid || isSaving) return;

    const changes = getProfileChanges(initialProfile, draft);
    if (Object.keys(changes).length === 0 && !isImageChanged) onClose();
    else onSave(changes);
  };

  return (
    <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-6">
      <div className="grid grid-cols-3 items-center gap-2">
        <Button variant="ghost" className="justify-self-start" disabled={isSaving} onClick={onClose}>
          취소
        </Button>
        <div className="justify-self-center">{title}</div>
        <Button type="submit" className="justify-self-end" disabled={isInvalid || isSaving}>
          저장
        </Button>
      </div>
      <FieldGroup>
        {imageField}
        <Field data-invalid={nameError !== null}>
          <FieldLabel htmlFor={nameInputId}>이름</FieldLabel>
          <Input
            id={nameInputId}
            ref={nameInputRef}
            value={draft.name}
            onChange={(event) => onNameChange(event.target.value)}
            maxLength={PROFILE_NAME_MAX_LENGTH}
            readOnly={isSaving}
            autoComplete="nickname"
            aria-invalid={nameError !== null}
            aria-describedby={nameError ? nameErrorId : undefined}
            className="h-11"
          />
          {nameError && <FieldError id={nameErrorId}>{nameError}</FieldError>}
        </Field>
        <Field data-invalid={handleError !== null}>
          <FieldLabel htmlFor={handleInputId}>아이디</FieldLabel>
          <InputGroup className="h-11">
            <InputGroupAddon aria-hidden>@</InputGroupAddon>
            <InputGroupInput
              id={handleInputId}
              ref={handleInputRef}
              value={draft.handle}
              onChange={handleHandleChange}
              readOnly={isSaving}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              autoComplete="off"
              aria-invalid={handleError !== null}
              aria-describedby={handleError ? `${handleRuleId} ${handleErrorId}` : handleRuleId}
            />
          </InputGroup>
          <FieldDescription id={handleRuleId}>영문 소문자, 숫자, 점, 밑줄, 붙임표로 3~30자</FieldDescription>
          {handleError && <FieldError id={handleErrorId}>{handleError}</FieldError>}
        </Field>
        <Field>
          <FieldLabel htmlFor={bioInputId}>소개</FieldLabel>
          <Textarea
            id={bioInputId}
            value={draft.bio}
            onChange={(event) => onBioChange(event.target.value)}
            maxLength={PROFILE_BIO_MAX_LENGTH}
            readOnly={isSaving}
            aria-describedby={bioCountId}
            className="min-h-28"
          />
          <FieldDescription id={bioCountId}>
            {draft.bio.length}/{PROFILE_BIO_MAX_LENGTH}
          </FieldDescription>
        </Field>
      </FieldGroup>
    </form>
  );
}
