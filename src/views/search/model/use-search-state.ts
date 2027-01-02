'use client';

import { useSearchParams } from 'next/navigation';
import { createContext, startTransition, useEffect, useRef, useState } from 'react';

import { getSearchPath } from '@/shared/config/navigation';
import { ALL_TAB, parseSearchTab, type SearchTabId } from '@/views/search/model/search-tabs';

export const SearchSuggestedTermContext = createContext<((term: string) => void) | null>(null);

const SEARCH_DELAY_MS = 300;

const createAddress = (keyword: string, tab: SearchTabId) =>
  getSearchPath({ keyword, tab: tab === ALL_TAB ? undefined : tab });

const readSearch = (searchParams: Pick<URLSearchParams, 'get'>) => {
  const keyword = (searchParams.get('query') ?? '').trim();
  const activeTab = parseSearchTab(searchParams.get('tab'));

  return { keyword, activeTab, address: createAddress(keyword, activeTab) };
};

// 주소창의 값은 화면에 알려지기 전에도 가장 새것이다.
const readCurrentSearch = () => readSearch(new URLSearchParams(window.location.search));

export const useSearchState = () => {
  const searchParams = useSearchParams();
  const { keyword, activeTab, address } = readSearch(searchParams);
  const [inputValue, setInputValue] = useState(keyword);
  const [writtenAddress, setWrittenAddress] = useState(address);
  const lastWrittenAddressRef = useRef(address);
  const pendingSearchRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  const writeSearch = (nextKeyword: string, nextTab: SearchTabId) => {
    const nextAddress = createAddress(nextKeyword, nextTab);
    lastWrittenAddressRef.current = nextAddress;
    // Next.js도 주소를 transition으로 알린다. 함께 바꾸면 늦게 알려진 주소를 그때 적은 주소와 견줄 수 있다.
    startTransition(() => setWrittenAddress(nextAddress));
    window.history.replaceState(null, '', nextAddress);
  };

  const changeInput = (nextInputValue: string) => {
    setInputValue(nextInputValue);
    clearTimeout(pendingSearchRef.current);
    pendingSearchRef.current = setTimeout(() => {
      writeSearch(nextInputValue, readCurrentSearch().activeTab);
    }, SEARCH_DELAY_MS);
  };

  const openTab = (nextTab: SearchTabId) => {
    clearTimeout(pendingSearchRef.current);
    writeSearch(inputValue, nextTab);
    window.scrollTo({ top: 0 });
  };

  const searchSuggestedTerm = (term: string) => {
    setInputValue(term);
    clearTimeout(pendingSearchRef.current);
    writeSearch(term, ALL_TAB);
  };

  const clear = () => searchSuggestedTerm('');

  useEffect(() => {
    // 스스로 바꾼 주소까지 입력칸에 되돌려 쓰면 그사이 이어 쓴 글자가 지워지고 조합하던 한글이 깨진다.
    if (address === writtenAddress) return;
    // 적은 주소가 아직 알려지지 않은 때도 밖에서 바뀐 것이 아니다.
    if (readCurrentSearch().address === lastWrittenAddressRef.current) return;

    setWrittenAddress(address);
    lastWrittenAddressRef.current = address;
    clearTimeout(pendingSearchRef.current);
    setInputValue(keyword);
  }, [address, keyword, writtenAddress]);

  useEffect(() => {
    const cancelPendingSearch = () => {
      clearTimeout(pendingSearchRef.current);
    };
    // 다음 화면이 늦게 열리는 동안에는 이 화면이 남아 있다. 그때 주소를 바꾸면 Next.js가 진행 중인 이동을 취소한다.
    const cancelPendingSearchOnLinkClick = (event: MouseEvent) => {
      const link = event.target instanceof Element && event.target.closest('a');
      if (link && link.pathname !== window.location.pathname) cancelPendingSearch();
    };

    document.addEventListener('click', cancelPendingSearchOnLinkClick, true);
    window.addEventListener('popstate', cancelPendingSearch);

    return () => {
      document.removeEventListener('click', cancelPendingSearchOnLinkClick, true);
      window.removeEventListener('popstate', cancelPendingSearch);
      cancelPendingSearch();
    };
  }, []);

  return { keyword, activeTab, inputValue, changeInput, openTab, clear, searchSuggestedTerm };
};
