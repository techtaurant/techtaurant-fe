'use client';

import Image from 'next/image';
import { type ChangeEvent, useId, useRef, useState } from 'react';

import type { OrganizationResponse } from '@/shared/api/generated';
import { useFileUrl } from '@/shared/lib/use-file-url';
import { OwnerAvatar } from '@/shared/ui/avatar';
import { Button } from '@/shared/ui/button';
import { FieldError } from '@/shared/ui/field';

const LOGO_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const LOGO_LIMIT = 2 * 1024 * 1024;
const TYPE_ERROR = 'PNG, JPG, WebP 형식만 올릴 수 있어요.';
const SIZE_ERROR = '로고는 2MB까지 올릴 수 있어요.';

export type OrganizationLogoChange = { type: 'keep' } | { type: 'replace'; file: File } | { type: 'remove' };

type Props = {
  organization: OrganizationResponse;
  change: OrganizationLogoChange;
  onChange: (change: OrganizationLogoChange) => void;
  disabled: boolean;
};

export function OrganizationLogoField({ organization, change, onChange, disabled }: Props) {
  const changeButton = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const errorId = useId();
  const [error, setError] = useState('');
  const preview = useFileUrl(change.type === 'replace' ? change.file : null);
  const imageUrl = change.type === 'keep' ? (organization.logoUrl ?? null) : preview;

  const select = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || disabled) return;
    if (!LOGO_TYPES.includes(file.type)) return setError(TYPE_ERROR);
    if (file.size > LOGO_LIMIT) return setError(SIZE_ERROR);
    setError('');
    onChange({ type: 'replace', file });
  };

  const remove = () => {
    setError('');
    onChange(organization.logoUrl ? { type: 'remove' } : { type: 'keep' });
    changeButton.current?.focus();
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-4">
        {imageUrl ? (
          <Image
            src={imageUrl}
            alt="조직 로고"
            width={80}
            height={80}
            unoptimized
            className="size-20 shrink-0 rounded-full object-cover"
          />
        ) : (
          <OwnerAvatar id={organization.id} name={organization.name} imageUrl={null} />
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            ref={changeButton}
            type="button"
            variant="outline"
            disabled={disabled}
            aria-describedby={error ? errorId : undefined}
            onClick={() => input.current?.click()}
          >
            로고 바꾸기
          </Button>
          <input
            ref={input}
            type="file"
            hidden
            aria-label="로고 파일"
            accept={LOGO_TYPES.join(',')}
            disabled={disabled}
            onChange={select}
          />
          {imageUrl && (
            <Button type="button" variant="ghost" disabled={disabled} onClick={remove}>
              로고 지우기
            </Button>
          )}
        </div>
      </div>
      {error && <FieldError id={errorId}>{error}</FieldError>}
    </div>
  );
}
