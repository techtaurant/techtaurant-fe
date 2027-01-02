'use client';

import { Search } from 'lucide-react';
import { useRef } from 'react';

import { PageColumn } from '@/shared/ui/page-column';
import { MAX_KEYWORD_LENGTH } from '@/views/search/config/constants';
import { ALL_TAB, RESULT_TYPE_LABELS, type ResultTabId, type SearchTabId } from '@/views/search/model/search-tabs';
import { SearchSuggestedTermContext, useSearchState } from '@/views/search/model/use-search-state';
import { SuggestedRooms } from '@/views/search/ui/active-room-tiles';
import { SearchEmptyState } from '@/views/search/ui/search-empty-state';
import { SearchForm } from '@/views/search/ui/search-form';
import { SearchLinkResults } from '@/views/search/ui/search-link-results';
import { SearchOrganizationResults } from '@/views/search/ui/search-organization-results';
import { SearchOverview } from '@/views/search/ui/search-overview';
import { SearchPostResults } from '@/views/search/ui/search-post-results';
import { SearchRoomResults } from '@/views/search/ui/search-room-results';
import { SearchTabChips } from '@/views/search/ui/search-tab-chips';
import { SearchUserResults } from '@/views/search/ui/search-user-results';

const EMPTY_KEYWORD_TITLE = '무엇을 찾고 있나요?';
const EMPTY_KEYWORD_DESCRIPTION = `${RESULT_TYPE_LABELS}을 한 번에 찾아요.`;
const LONG_KEYWORD_MESSAGE = `검색어는 ${MAX_KEYWORD_LENGTH}자까지 쓸 수 있어요.`;

const TAB_RESULTS = {
  all: SearchOverview,
  posts: SearchPostResults,
  links: SearchLinkResults,
  rooms: SearchRoomResults,
  orgs: SearchOrganizationResults,
  people: SearchUserResults,
};

export function SearchView() {
  const { keyword, activeTab, inputValue, changeInput, openTab, clear, searchSuggestedTerm } = useSearchState();
  const TabResults = TAB_RESULTS[activeTab];
  const isKeywordTooLong = keyword.length > MAX_KEYWORD_LENGTH;
  const tabChipsRef = useRef<HTMLDivElement>(null);

  // 결과에서 누른 버튼은 화면이 바뀌며 사라진다. 열린 탭의 칩으로 포커스를 옮겨 자리를 잃지 않게 한다.
  const focusTab = (tab: SearchTabId) => {
    tabChipsRef.current?.querySelector<HTMLElement>(`[data-tab="${tab}"]`)?.focus();
  };

  const openTabFromResults = (tab: ResultTabId) => {
    openTab(tab);
    focusTab(tab);
  };

  const openSuggestedTerm = (term: string) => {
    searchSuggestedTerm(term);
    focusTab(ALL_TAB);
  };

  return (
    <PageColumn>
      <div className="flex flex-col gap-6 pb-6">
        <h1 className="sr-only">검색</h1>
        <SearchForm inputValue={inputValue} onInputChange={changeInput} onClear={clear} />
        {!keyword && (
          <>
            <SearchEmptyState icon={Search} title={EMPTY_KEYWORD_TITLE} description={EMPTY_KEYWORD_DESCRIPTION} />
            <SuggestedRooms />
          </>
        )}
        {isKeywordTooLong && <p className="text-muted-foreground text-center text-sm">{LONG_KEYWORD_MESSAGE}</p>}
        {keyword && !isKeywordTooLong && (
          <>
            <SearchTabChips ref={tabChipsRef} keyword={keyword} activeTab={activeTab} onOpenTab={openTab} />
            <SearchSuggestedTermContext value={openSuggestedTerm}>
              <TabResults keyword={keyword} onOpenTab={openTabFromResults} />
            </SearchSuggestedTermContext>
          </>
        )}
      </div>
    </PageColumn>
  );
}
