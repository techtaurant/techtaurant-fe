import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import type * as React from 'react';
import { type ReactNode, startTransition, useEffect, useLayoutEffect, useMemo, useState } from 'react';

import { createSearchSummary } from '@/entities/search/testing/create-search-summary';
import { SearchView } from '@/views/search/ui/search-view';

const EMPTY_STATE_TITLE = '무엇을 찾고 있나요?';
const SEARCH_DELAY_MS = 300;
const HISTORY_TRAVERSAL_MS = 10;

jest.mock('next/navigation', () => {
  const { createContext, useContext } = jest.requireActual<typeof React>('react');
  const SearchParamsContext = createContext(new URLSearchParams());

  return { SearchParamsContext, useSearchParams: () => useContext(SearchParamsContext) };
});

const { SearchParamsContext } = jest.requireMock<{ SearchParamsContext: React.Context<URLSearchParams> }>(
  'next/navigation',
);

const getAddress = () => `${window.location.pathname}${window.location.search}`;

// 앞 주소를 화면에 반영하는 도중에 사용자가 이어 쓰는 일을 끼워 넣는 자리다.
const announcement: { interrupt?: () => void } = {};

// Next.js 16.5.3의 app-router.js가 주소를 알리는 순서를 그대로 따른다. 바뀐 주소는 transition으로 알리므로 늦을 수 있고,
// 여러 번 바뀌면 마지막 것만 알리기도 한다. 화면에 반영할 때는 그 주소를 주소창에 다시 적는다.
function NextRouter({ children }: { children: ReactNode }) {
  const [route, setRoute] = useState(() => ({ address: getAddress() }));
  const { address } = route;
  const searchParams = useMemo(() => new URL(address, window.location.origin).searchParams, [address]);

  useLayoutEffect(() => {
    const { interrupt } = announcement;
    announcement.interrupt = undefined;
    interrupt?.();
    History.prototype.replaceState.call(window.history, null, '', route.address);
  }, [route]);

  useEffect(() => {
    const announceAddress = () => {
      const nextRoute = { address: getAddress() };
      startTransition(() => setRoute(nextRoute));
    };
    const { history } = window;
    const changeAddress = (method: 'pushState' | 'replaceState') => (state: unknown, unused: string, url: string) => {
      History.prototype[method].call(history, state, unused, url);
      announceAddress();
    };
    Object.assign(history, { pushState: changeAddress('pushState'), replaceState: changeAddress('replaceState') });
    window.addEventListener('popstate', announceAddress);

    return () => {
      Reflect.deleteProperty(history, 'pushState');
      Reflect.deleteProperty(history, 'replaceState');
      window.removeEventListener('popstate', announceAddress);
    };
  }, []);

  return <SearchParamsContext value={searchParams}>{children}</SearchParamsContext>;
}

const originalFetch = global.fetch;
const fetchMock = jest.fn<Promise<Response>, Parameters<typeof fetch>>();

const getSearchedKeywords = () =>
  fetchMock.mock.calls.map(([url]) => new URL(String(url), 'https://api.example.com').searchParams.get('keyword'));

const respondWithNoResults = async () =>
  ({
    ok: true,
    status: 200,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ data: createSearchSummary() }),
  }) as unknown as Response;

const openSearch = async (address: string) => {
  window.history.pushState(null, '', address);
  await act(async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <NextRouter>
          <SearchView />
        </NextRouter>
      </QueryClientProvider>,
    );
  });
};

const getSearchInput = () => screen.getByRole('textbox', { name: '검색어' });

// user-event와 fireEvent는 저마다 act로 감싸 그때까지 밀린 알림을 모두 끝낸다. 알림보다 먼저 쓰려면 이벤트를 직접 보낸다.
const continueTyping = (text: string) => {
  const input = getSearchInput() as HTMLInputElement;
  input.setRangeText(text, input.value.length, input.value.length, 'end');
  input.dispatchEvent(new Event('input', { bubbles: true }));
};

const stopTyping = () => jest.advanceTimersByTime(SEARCH_DELAY_MS);

const typeAndStop = (text: string) => {
  continueTyping(text);
  stopTyping();
};

// act가 끝나야 바뀐 주소가 화면에 알려진다. 한 act 안에서 한 일은 모두 앞 주소가 알려지기 전에 일어난 일이다.
const beforeAnnouncement = (work: () => void) =>
  act(async () => {
    work();
    // jsdom은 뒤로 가기와 앞으로 가기를 타이머로 처리한다.
    await jest.advanceTimersByTimeAsync(HISTORY_TRAVERSAL_MS);
  });

const passTime = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));

describe('검색 화면에서 이어 쓰기', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    fetchMock.mockReset().mockImplementation(respondWithNoResults);
    global.fetch = async (input, options) => {
      const url = typeof input === 'object' && 'url' in input ? input.url : String(input);
      const method = options?.method ?? (typeof input === 'object' && 'method' in input ? input.method : 'GET');
      if (method.toUpperCase() === 'GET' && new URL(url, window.location.origin).pathname === '/open-api/rooms') {
        return {
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({ data: { content: [], nextCursor: null } }),
        } as unknown as Response;
      }
      return fetchMock(input, options);
    };
    window.scrollTo = jest.fn();
  });

  afterEach(() => {
    announcement.interrupt = undefined;
    jest.useRealTimers();
    global.fetch = originalFetch;
  });

  it('앞에 적은 주소가 다음 주소를 적은 뒤에 늦게 알려져도 이어 쓴 글자가 남고 마지막 글자로 찾는다', async () => {
    await openSearch('/search');

    await beforeAnnouncement(() => {
      typeAndStop('post');
      continueTyping('gres');
      announcement.interrupt = () => {
        stopTyping();
        continueTyping('ql');
      };
    });
    expect(getSearchInput()).toHaveValue('postgresql');
    await passTime(SEARCH_DELAY_MS);

    expect(getSearchInput()).toHaveValue('postgresql');
    expect(getAddress()).toBe('/search?query=postgresql');
    expect(getSearchedKeywords().at(-1)).toBe('postgresql');
  });

  it('적은 주소가 알려지기 전에 메뉴의 "검색"을 누르면 쓴 글자를 비우고 처음 안내를 보인다', async () => {
    await openSearch('/search');

    await beforeAnnouncement(() => {
      typeAndStop('post');
      window.history.pushState(null, '', '/search');
    });
    await passTime(1000);

    expect(getSearchInput()).toHaveValue('');
    expect(getAddress()).toBe('/search');
    expect(screen.getByText(EMPTY_STATE_TITLE)).toBeVisible();
    expect(getSearchedKeywords()).toEqual([]);
  });

  it('적은 주소가 알려지기 전에 앞서 찾은 검색어의 주소로 뒤로 가면 입력칸이 그 검색어로 바뀐다', async () => {
    await openSearch('/search?query=post');
    await beforeAnnouncement(() => window.history.pushState(null, '', '/search'));
    await beforeAnnouncement(() => typeAndStop('post'));

    await beforeAnnouncement(() => {
      typeAndStop('gres');
      window.history.back();
    });
    await passTime(1000);

    expect(getAddress()).toBe('/search?query=post');
    expect(getSearchInput()).toHaveValue('post');
  });

  it('검색어 둘을 차례로 적고 알려지기 전에 앞 검색어의 링크를 열면 입력칸과 결과가 그 검색어를 따른다', async () => {
    await openSearch('/search');

    await beforeAnnouncement(() => {
      typeAndStop('post');
      typeAndStop('gres');
      window.history.pushState(null, '', '/search?query=post');
    });
    await passTime(1000);

    expect(getAddress()).toBe('/search?query=post');
    expect(getSearchInput()).toHaveValue('post');
    expect(getSearchedKeywords()).toEqual(['post']);
  });

  it('앞서 적은 적이 있는 검색어라도 뒤로 가기와 앞으로 가기로 열리면 입력칸이 따른다', async () => {
    await openSearch('/search?query=post');
    await beforeAnnouncement(() => window.history.pushState(null, '', '/search'));
    await beforeAnnouncement(() => typeAndStop('post'));
    await beforeAnnouncement(() => typeAndStop('gres'));
    expect(getSearchInput()).toHaveValue('postgres');

    await beforeAnnouncement(() => window.history.back());
    expect(getAddress()).toBe('/search?query=post');
    expect(getSearchInput()).toHaveValue('post');

    await beforeAnnouncement(() => window.history.forward());
    expect(getAddress()).toBe('/search?query=postgres');
    expect(getSearchInput()).toHaveValue('postgres');
  });

  it('적은 주소가 알려지기 전에 이어 쓰고 칩을 누르면 마지막 글자와 고른 탭이 함께 남는다', async () => {
    await openSearch('/search?query=post');

    await beforeAnnouncement(() => {
      typeAndStop('gres');
      continueTyping('ql');
      screen.getByRole('button', { name: /^글/ }).click();
    });
    await passTime(1000);

    expect(getAddress()).toBe('/search?query=postgresql&tab=posts');
    expect(getSearchInput()).toHaveValue('postgresql');
  });

  it('칩을 누른 주소가 알려지기 전에 이어 쓰면 그 탭에서 마지막 글자로 찾는다', async () => {
    await openSearch('/search?query=post');

    await beforeAnnouncement(() => {
      screen.getByRole('button', { name: /^글/ }).click();
      typeAndStop('gres');
    });
    await passTime(1000);

    expect(getAddress()).toBe('/search?query=postgres&tab=posts');
    expect(getSearchInput()).toHaveValue('postgres');
  });

  it('쓰자마자 칩을 누르고 바로 메뉴의 "검색"을 눌러도, 기다리던 검색이 처음 화면의 주소를 덮어쓰지 않는다', async () => {
    await openSearch('/search?query=post');

    await beforeAnnouncement(() => {
      continueTyping('gres');
      screen.getByRole('button', { name: /^글/ }).click();
      window.history.pushState(null, '', '/search');
      stopTyping();
    });

    expect(getAddress()).toBe('/search');
    expect(getSearchInput()).toHaveValue('');
  });
});
