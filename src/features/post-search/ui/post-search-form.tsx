'use client';

import { useRouter } from 'next/navigation';
import { type KeyboardEvent, type SyntheticEvent, useState } from 'react';

import { useSearchKeyword } from '@/features/post-search/model/use-search-keyword';
import { SEARCH_PATH } from '@/shared/config/navigation';
import { SearchInput } from '@/shared/ui/search-input';

export function PostSearchForm() {
  const router = useRouter();
  const keyword = useSearchKeyword();
  const [value, setValue] = useState(keyword);

  const handleSubmit = (event: SyntheticEvent<HTMLFormElement, SubmitEvent>) => {
    event.preventDefault();
    const query = value.trim();

    if (!query) return;

    router.push(`${SEARCH_PATH}?query=${encodeURIComponent(query)}`);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' && event.nativeEvent.isComposing) event.preventDefault();
  };

  return (
    <form onSubmit={handleSubmit} className="mx-8 hidden w-full max-w-150 md:block">
      <SearchInput
        name="query"
        placeholder="검색"
        value={value}
        onValueChange={setValue}
        hasClearButton={false}
        minLength={2}
        maxLength={100}
        required
        onKeyDown={handleKeyDown}
        className="bg-muted h-9 w-full rounded-lg px-3 focus-within:ring-2 focus-within:ring-current/20 focus-within:ring-inset [&>svg]:mr-2 [&>svg]:size-5"
      />
    </form>
  );
}
