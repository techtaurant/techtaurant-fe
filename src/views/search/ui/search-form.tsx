'use client';

import { Search, X } from 'lucide-react';
import { type SyntheticEvent, useId, useRef } from 'react';

import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from '@/shared/ui/input-group';
import { MAX_KEYWORD_LENGTH } from '@/views/search/config/constants';
import { RESULT_TYPE_LABELS } from '@/views/search/model/search-tabs';

const INPUT_LABEL = '검색어';
const INPUT_PLACEHOLDER = `${RESULT_TYPE_LABELS} 검색`;
const CLEAR_BUTTON_LABEL = '검색어 지우기';

type Props = {
  inputValue: string;
  onInputChange: (inputValue: string) => void;
  onClear: () => void;
};

export function SearchForm({ inputValue, onInputChange, onClear }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();

  // 결과는 입력하는 동안 나오므로 엔터와 검색 키는 휴대폰 키보드만 내린다.
  const handleSubmit = (event: SyntheticEvent<HTMLFormElement, SubmitEvent>) => {
    event.preventDefault();
    inputRef.current?.blur();
  };

  const handleClearButtonClick = () => {
    onClear();
    inputRef.current?.focus();
  };

  return (
    <form role="search" onSubmit={handleSubmit}>
      <label htmlFor={inputId} className="sr-only">
        {INPUT_LABEL}
      </label>
      <InputGroup variant="composer" className="items-center">
        <InputGroupAddon>
          <Search aria-hidden className="ml-2 size-5" />
        </InputGroupAddon>
        <InputGroupInput
          ref={inputRef}
          id={inputId}
          className="h-11"
          value={inputValue}
          onChange={(event) => onInputChange(event.target.value)}
          placeholder={INPUT_PLACEHOLDER}
          maxLength={MAX_KEYWORD_LENGTH}
          autoComplete="off"
          enterKeyHint="search"
          // 검색어가 든 주소로 열면 휴대폰 키보드가 결과를 가리므로 포커스를 두지 않는다.
          autoFocus={!inputValue}
        />
        {inputValue && (
          <InputGroupAddon align="inline-end">
            <InputGroupButton size="composer" aria-label={CLEAR_BUTTON_LABEL} onClick={handleClearButtonClick}>
              <X aria-hidden />
            </InputGroupButton>
          </InputGroupAddon>
        )}
      </InputGroup>
    </form>
  );
}
