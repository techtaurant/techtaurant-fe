'use client';

import { PageColumn } from '@/shared/ui/page-column';
import { useSearchState } from '@/views/search/model/use-search-state';
import { SearchForm } from '@/views/search/ui/search-form';
import { SearchResults } from '@/views/search/ui/search-results';

export function SearchView() {
  const { keyword, inputValue, changeInput, clear } = useSearchState();

  return (
    <PageColumn>
      <div className="flex flex-col gap-6 pb-6">
        <h1 className="sr-only">검색</h1>
        <SearchForm inputValue={inputValue} onInputChange={changeInput} onClear={clear} />
        <SearchResults keyword={keyword} />
      </div>
    </PageColumn>
  );
}
