'use client';

import { Search } from 'lucide-react';
import { useId, useRef, useState } from 'react';

import { useDebouncedValue } from '@/shared/lib/use-debounced-value';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/shared/ui/input-group';
import { PageColumn } from '@/shared/ui/page-column';
import { RoomListResults } from '@/views/room-list/ui/room-list-results';

const SEARCH_LABEL = '이름이나 태그로 찾기';
const SEARCH_PLACEHOLDER = '예: postgres, 백엔드';
const SEARCH_DELAY_MS = 300;

export function RoomListView() {
  const searchInputId = useId();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [inputValue, setInputValue] = useState('');
  const trimmedInputValue = inputValue.trim();
  // 검색칸을 비우면 기다리지 않고 바로 전체 목록으로 돌아간다.
  const keyword = useDebouncedValue({ value: trimmedInputValue, delayMs: trimmedInputValue ? SEARCH_DELAY_MS : 0 });

  const clearSearch = () => {
    setInputValue('');
    searchInputRef.current?.focus();
  };

  return (
    <PageColumn>
      <div className="flex flex-col gap-6 pb-6">
        <h1 className="text-3xl">방</h1>
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-2">
            <label htmlFor={searchInputId} className="text-muted-foreground text-sm">
              {SEARCH_LABEL}
            </label>
            {/* 터치 영역에 맞춰 48px로 높인다. */}
            <InputGroup className="h-12">
              <InputGroupAddon>
                <Search aria-hidden />
              </InputGroupAddon>
              <InputGroupInput
                ref={searchInputRef}
                id={searchInputId}
                type="search"
                value={inputValue}
                onChange={(event) => setInputValue(event.target.value)}
                placeholder={SEARCH_PLACEHOLDER}
              />
            </InputGroup>
          </div>
          <RoomListResults keyword={keyword} onClearSearch={clearSearch} />
        </div>
      </div>
    </PageColumn>
  );
}
