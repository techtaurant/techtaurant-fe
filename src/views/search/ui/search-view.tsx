'use client';

import { Search } from 'lucide-react';

import { PageColumn } from '@/shared/ui/page-column';
import { MAX_KEYWORD_LENGTH } from '@/views/search/config/constants';
import { RESULT_TYPE_LABELS } from '@/views/search/model/search-tabs';
import { useSearchState } from '@/views/search/model/use-search-state';
import { SearchEmptyState } from '@/views/search/ui/search-empty-state';
import { SearchForm } from '@/views/search/ui/search-form';
import { SearchOrganizationResults } from '@/views/search/ui/search-organization-results';
import { SearchOverview } from '@/views/search/ui/search-overview';
import { SearchPostResults } from '@/views/search/ui/search-post-results';
import { SearchTabChips } from '@/views/search/ui/search-tab-chips';
import { SearchUserResults } from '@/views/search/ui/search-user-results';

const EMPTY_KEYWORD_TITLE = '무엇을 찾고 있나요?';
const EMPTY_KEYWORD_DESCRIPTION = `${RESULT_TYPE_LABELS}을 한 번에 찾아요.`;
const LONG_KEYWORD_MESSAGE = `검색어는 ${MAX_KEYWORD_LENGTH}자까지 쓸 수 있어요.`;

const TAB_RESULTS = {
  all: SearchOverview,
  posts: SearchPostResults,
  orgs: SearchOrganizationResults,
  people: SearchUserResults,
};

export function SearchView() {
  const { keyword, activeTab, inputValue, changeInput, openTab, clear } = useSearchState();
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
        {keyword && !isKeywordTooLong && (
          <>
            <SearchTabChips keyword={keyword} activeTab={activeTab} onOpenTab={openTab} />
            <TabResults keyword={keyword} onOpenTab={openTab} />
          </>
        )}
      </div>
    </PageColumn>
  );
}
