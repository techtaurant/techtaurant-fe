'use client';

import { type ChangeEvent, useId, useRef } from 'react';

import { ATTACHMENT_ACCEPTED_MIME_TYPES } from '@/entities/attachment';
import { UserAvatar } from '@/entities/user';
import type { UserResponse } from '@/shared/api/generated';
import { useFileUrl } from '@/shared/lib/use-file-url';
import { Button } from '@/shared/ui/button';
import { FieldError } from '@/shared/ui/field';

type Props = {
  user: UserResponse;
  imageFile: File | null;
  error: string | null;
  disabled: boolean;
  onImageSelect: (file: File) => void;
};

export function ProfileImageField({ user, imageFile, error, disabled, onImageSelect }: Props) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const errorId = useId();
  const previewUrl = useFileUrl(imageFile);

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // 거절된 파일을 다시 골라도 change가 나도록 비운다.
    event.target.value = '';

    if (file) onImageSelect(file);
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-4">
        <span aria-hidden>
          <UserAvatar
            userId={user.id}
            name={user.name}
            profileImageUrl={previewUrl ?? user.profileImageUrl}
            unoptimized={previewUrl !== null}
            className="size-20"
            fallbackClassName="text-2xl font-bold"
          />
        </span>
        <Button
          variant="outline"
          disabled={disabled}
          aria-describedby={error ? errorId : undefined}
          onClick={() => fileInputRef.current?.click()}
        >
          사진 바꾸기
        </Button>
        <input
          ref={fileInputRef}
          type="file"
          accept={ATTACHMENT_ACCEPTED_MIME_TYPES.join(',')}
          hidden
          onChange={handleFileChange}
        />
      </div>
      {error && <FieldError id={errorId}>{error}</FieldError>}
    </div>
  );
}
