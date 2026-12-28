'use client';

import { useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

import { getSearchPath } from '@/shared/config/navigation';

const SEARCH_DELAY_MS = 300;

export const useSearchState = () => {
  const searchParams = useSearchParams();
  const keyword = (searchParams.get('query') ?? '').trim();
  const [inputValue, setInputValue] = useState(keyword);
  const lastWrittenKeywordRef = useRef(keyword);
  const pendingSearchRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  const writeKeyword = (nextKeyword: string) => {
    lastWrittenKeywordRef.current = nextKeyword.trim();
    window.history.replaceState(null, '', getSearchPath({ keyword: nextKeyword }));
  };

  const changeInput = (nextInputValue: string) => {
    setInputValue(nextInputValue);
    clearTimeout(pendingSearchRef.current);
    pendingSearchRef.current = setTimeout(() => {
      writeKeyword(nextInputValue);
    }, SEARCH_DELAY_MS);
  };

  const clear = () => {
    setInputValue('');
    clearTimeout(pendingSearchRef.current);
    writeKeyword('');
  };

  useEffect(() => {
    // 스스로 바꾼 주소까지 입력칸에 되돌려 쓰면 그사이 이어 쓴 글자가 지워지고 조합하던 한글이 깨진다.
    if (keyword === lastWrittenKeywordRef.current) return;

    lastWrittenKeywordRef.current = keyword;
    clearTimeout(pendingSearchRef.current);
    setInputValue(keyword);
  }, [keyword]);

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

  return { keyword, inputValue, changeInput, clear };
};
