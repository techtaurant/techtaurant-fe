'use client';

import { Search } from 'lucide-react';

import { PageColumn } from '@/shared/ui/page-column';
import { MAX_KEYWORD_LENGTH } from '@/views/search/config/constants';
import { useSearchState } from '@/views/search/model/use-search-state';
import { SearchEmptyState } from '@/views/search/ui/search-empty-state';
import { SearchForm } from '@/views/search/ui/search-form';
import { SearchOrganizationResults } from '@/views/search/ui/search-organization-results';
import { SearchPostResults } from '@/views/search/ui/search-post-results';
import { SearchUserResults } from '@/views/search/ui/search-user-results';

const EMPTY_KEYWORD_TITLE = '무엇을 찾고 있나요?';
const EMPTY_KEYWORD_DESCRIPTION = '제목이나 본문에 든 낱말로 글을 찾아요.';
const LONG_KEYWORD_MESSAGE = `검색어는 ${MAX_KEYWORD_LENGTH}자까지 쓸 수 있어요.`;

const TAB_RESULTS = {
  all: SearchPostResults,
  posts: SearchPostResults,
  orgs: SearchOrganizationResults,
  people: SearchUserResults,
};

export function SearchView() {
  const { keyword, activeTab, inputValue, changeInput, clear } = useSearchState();
  const TabResults = TAB_RESULTS[activeTab];
  const isKeywordTooLong = keyword.length > MAX_KEYWORD_LENGTH;

  return (
    <PageColumn>
      <div className="flex flex-col gap-6 pb-6">
        <h1 className="sr-only">검색</h1>
        <SearchForm inputValue={inputValue} onInputChange={changeInput} onClear={clear} />
        {!keyword && (
          <SearchEmptyState icon={Search} title={EMPTY_KEYWORD_TITLE} description={EMPTY_KEYWORD_DESCRIPTION} />
        )}
        {isKeywordTooLong && <p className="text-muted-foreground text-center text-sm">{LONG_KEYWORD_MESSAGE}</p>}
        {keyword && !isKeywordTooLong && <TabResults keyword={keyword} />}
      </div>
    </PageColumn>
  );
}
