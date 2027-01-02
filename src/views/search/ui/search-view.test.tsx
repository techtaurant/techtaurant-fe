import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Link from 'next/link';
import type * as React from 'react';

import { removeCachedPost } from '@/entities/post-list';
import { createRoom } from '@/entities/room/testing/create-room';
import { createSearchLink } from '@/entities/search/testing/create-search-link';
import { createSearchOrganization } from '@/entities/search/testing/create-search-organization';
import { createSearchPost } from '@/entities/search/testing/create-search-post';
import { createSearchRoom } from '@/entities/search/testing/create-search-room';
import { createSearchSummary } from '@/entities/search/testing/create-search-summary';
import { createSearchUser } from '@/entities/search/testing/create-search-user';
import { SearchView } from '@/views/search/ui/search-view';

const EMPTY_STATE_TITLE = '무엇을 찾고 있나요?';
const LOADING_LABEL = '검색 결과를 불러오는 중';
const LOAD_ERROR_TITLE = '검색 결과를 불러오지 못했어요.';
const SEARCH_DELAY_MS = 300;
const SUMMARY_PATH = '/open-api/search';
const FIRST_POST = createSearchPost({ id: 'first', title: '첫 글' });
const SECOND_POST = createSearchPost({ id: 'second', title: '둘째 글' });
const THIRD_POST = createSearchPost({ id: 'third', title: '셋째 글' });

const mockPush = jest.fn();
const mockScrollTo = jest.fn();
const mockAddress = {
  listeners: new Set<() => void>(),
  searchParams: new URLSearchParams(),
};

jest.mock('next/navigation', () => {
  const { useSyncExternalStore } = jest.requireActual<typeof React>('react');
  const subscribe = (listener: () => void) => {
    mockAddress.listeners.add(listener);
    return () => mockAddress.listeners.delete(listener);
  };

  return {
    useRouter: () => ({ push: mockPush }),
    usePathname: () => window.location.pathname,
    useSearchParams: () => useSyncExternalStore(subscribe, () => mockAddress.searchParams),
  };
});

const originalFetch = global.fetch;
const fetchMock = jest.fn<Promise<Response>, Parameters<typeof fetch>>();

const getKeyword = (url: Parameters<typeof fetch>[0]) =>
  new URL(String(url), 'https://api.example.com').searchParams.get('keyword');

const getPath = (url: Parameters<typeof fetch>[0]) => new URL(String(url), 'https://api.example.com').pathname;

const getRequestedPaths = () => fetchMock.mock.calls.map(([url]) => getPath(url));

const getSearchedKeywords = () => fetchMock.mock.calls.map(([url]) => getKeyword(url));

const createResponse = (body: unknown, status = 200) =>
  ({
    ok: status === 200,
    status,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => body,
  }) as unknown as Response;

const createPage = (results: unknown[], nextCursor: string | null = null) =>
  createResponse({ data: { content: results, nextCursor } });

const createSummaryOfPosts = (posts: ReturnType<typeof createSearchPost>[]) =>
  createResponse({ data: createSearchSummary({ posts: { totalCount: posts.length, content: posts } }) });

const respondWithMatchingPost = async (url: Parameters<typeof fetch>[0]) => {
  const posts = [createSearchPost({ title: `${getKeyword(url)} 입문` })];
  return getPath(url) === SUMMARY_PATH ? createSummaryOfPosts(posts) : createPage(posts);
};

// 묶음 요청과 종류 목록 요청에 따로 답한다.
const respondSeparately = (respondToSummary: () => Response, respondToList: () => Response | Promise<Response>) => {
  fetchMock.mockImplementation(async (url) => (getPath(url) === SUMMARY_PATH ? respondToSummary() : respondToList()));
};

const respondWithResults = (...results: unknown[]) => {
  respondSeparately(
    () => createSummaryOfPosts([]),
    () => createPage(results),
  );
};

const respondWithSummary = (...groups: Parameters<typeof createSearchSummary>) => {
  respondSeparately(
    () => createResponse({ data: createSearchSummary(...groups) }),
    () => createPage([FIRST_POST]),
  );
};

const respondWithFailure = () => {
  fetchMock.mockImplementation(async () => createResponse({ message: '서버 오류' }, 500));
};

// 답을 붙잡아 두어 기다리는 동안의 화면을 만든다.
const holdResponses = () => {
  fetchMock.mockImplementation(() => new Promise(() => {}));
};

const getRequestedCursors = () =>
  fetchMock.mock.calls
    .filter(([url]) => getPath(url) !== SUMMARY_PATH)
    .map(([url]) => new URL(String(url), 'https://api.example.com').searchParams.get('cursor'));

// 앞의 쪽들을 차례로 주고, 그다음부터는 respondToRest로 답한다.
const respondWithPages = (pages: Response[], respondToRest: () => Response | Promise<Response>) => {
  respondSeparately(
    () => createSummaryOfPosts([]),
    () => pages.shift() ?? respondToRest(),
  );
};

// jsdom에는 IntersectionObserver가 없다. 브라우저처럼 보임이 바뀔 때뿐 아니라 지켜보기를 시작할 때도 알린다.
const watchListEnd = () => {
  const watchers = new Set<() => void>();
  let isIntersecting = false;

  class FakeIntersectionObserver {
    private readonly notify = () => this.callback([{ isIntersecting } as IntersectionObserverEntry], this as never);

    constructor(private readonly callback: IntersectionObserverCallback) {}

    observe() {
      watchers.add(this.notify);
      queueMicrotask(() => watchers.has(this.notify) && this.notify());
    }

    unobserve() {
      watchers.delete(this.notify);
    }

    disconnect() {
      watchers.delete(this.notify);
    }
  }

  Object.defineProperty(window, 'IntersectionObserver', { configurable: true, value: FakeIntersectionObserver });
  const show = (isShown: boolean) =>
    act(async () => {
      isIntersecting = isShown;
      watchers.forEach((notify) => notify());
    });

  return { enter: () => show(true), leave: () => show(false) };
};

const getAddress = () => `${window.location.pathname}${window.location.search}`;

// Next.js는 주소가 바뀐 것을 useSearchParams에 조금 늦게 알린다. 그 사이에 쓴 글자를 다루는 테스트가 있어 알리는 때를 직접 정한다.
const announceAddress = () =>
  act(async () => {
    mockAddress.searchParams = new URLSearchParams(window.location.search);
    mockAddress.listeners.forEach((listener) => listener());
  });

const changeAddressFromOutside = async (address: string) => {
  window.history.pushState(null, '', address);
  await announceAddress();
};

const passTime = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));

const createSearchQueryClient = () => new QueryClient({ defaultOptions: { queries: { retry: 0, staleTime: 60_000 } } });

const openSearch = async (address: string, queryClient = createSearchQueryClient()) => {
  await changeAddressFromOutside(address);

  return render(
    <QueryClientProvider client={queryClient}>
      <SearchView />
    </QueryClientProvider>,
  );
};

// 글자를 쓰는 동안 시간이 저절로 흐르지 않게 한다. 흘려보낼 때는 passTime을 부른다.
const setupUser = () => userEvent.setup({ delay: null });

const getSearchInput = () => screen.getByRole('textbox');

// 맞는 글자를 나눠 그리므로 제목은 줄 전체인 링크의 이름으로 찾는다.
const findResult = (title: string) => screen.findByRole('link', { name: new RegExp(title) });
const queryResult = (title: string) => screen.queryByRole('link', { name: new RegExp(title) });
const getChip = (label: string) => screen.getByRole('button', { name: new RegExp(`^${label}(, 결과 \\d+개)?$`) });
const getChipNames = () =>
  within(screen.getByRole('group', { name: '검색 결과 종류' }))
    .getAllByRole('button')
    .map((chip) => chip.getAttribute('aria-label') ?? chip.textContent);
const getResultRow = async () => within(await screen.findByRole('link'));

describe('검색 화면', () => {
  const rooms = ['MCP', '웹', '성능', '서버'].map((name, i) => createRoom({ id: String(i), name, memberCount: 1284 }));
  const roomRequests: string[] = [];
  let roomResponse: Response;

  beforeEach(() => {
    jest.useFakeTimers();
    mockPush.mockReset();
    fetchMock.mockReset().mockImplementation(respondWithMatchingPost);
    roomRequests.length = 0;
    roomResponse = createPage([]);
    global.fetch = async (url, options) => {
      if (getPath(url) !== '/open-api/rooms') return fetchMock(url, options);
      const { pathname, search } = new URL(String(url), 'https://api.example.com');
      roomRequests.push(pathname + search);
      return roomResponse;
    };
    mockScrollTo.mockReset();
    window.scrollTo = mockScrollTo;
  });

  afterEach(() => {
    jest.useRealTimers();
    global.fetch = originalFetch;
  });

  it('대화 중인 사람이 없으면 참여자가 많은 방을 받은 순서대로 보여 준다', async () => {
    roomResponse = createPage(rooms);
    await openSearch('/search');

    const group = within(await screen.findByRole('region', { name: '참여자가 많은 방' }));
    expect(group.getAllByRole('link').map((tile) => tile.getAttribute('href'))).toEqual(
      rooms.map(({ id }) => `/rooms/${id}`),
    );
    expect(group.getAllByRole('link')[0]).toHaveTextContent('#MCP참여 1,284명');
    expect(roomRequests).toEqual(['/open-api/rooms?size=4']);
  });

  it('방 목록을 다시 읽지 못해도 보이던 타일로 방에 갈 수 있다', async () => {
    const client = createSearchQueryClient();
    roomResponse = createPage(rooms);
    await openSearch('/search', client);
    expect(await screen.findByRole('link', { name: /#MCP/ })).toBeVisible();

    roomResponse = createResponse({}, 500);
    await act(async () => client.refetchQueries());
    await passTime(1);

    expect(roomRequests).toHaveLength(2);
    expect(screen.getByRole('link', { name: /#MCP/ })).toHaveAttribute('href', '/rooms/0');
  });

  it('글 탭에서 결과가 없어 추천한 방 이름을 누르면 즉시 전체 탭에서 찾는다', async () => {
    roomResponse = createPage(rooms);
    respondWithResults();
    await openSearch('/search?query=none&tab=posts');
    const suggestions = within(await screen.findByRole('list', { name: '추천 검색어' }));
    await setupUser().click(suggestions.getByRole('button', { name: 'MCP' }));

    expect(getSearchInput()).toHaveValue('MCP');
    expect(getAddress()).toBe('/search?query=MCP');
    await announceAddress();
    expect(getChip('전체')).toHaveAttribute('aria-pressed', 'true');
    expect(getSearchedKeywords()).toContain('MCP');
  });

  it.each(['', '&tab=posts'])('추천 검색어를 키보드로 선택하면 전체 탭의 칩에 초점이 간다(%s)', async (tab) => {
    const user = setupUser();
    roomResponse = createPage(rooms);
    respondWithResults();
    await openSearch(`/search?query=none${tab}`);
    const suggestion = await screen.findByRole('button', { name: 'MCP' });
    fetchMock.mockImplementation(respondWithMatchingPost);

    suggestion.focus();
    await user.keyboard('{Enter}');
    await announceAddress();

    expect(await findResult('MCP 입문')).toBeVisible();
    expect(suggestion).not.toBeInTheDocument();
    expect(getChip('전체')).toHaveAttribute('aria-pressed', 'true');
    expect(getChip('전체')).toHaveFocus();
  });

  it('방 목록을 받지 못해도 타일과 추천만 숨기고 계속 검색할 수 있다', async () => {
    roomResponse = createResponse({}, 500);
    await openSearch('/search');
    await passTime(1);
    expect(roomRequests).toHaveLength(1);
    expect(screen.queryByTestId('active-room-tiles')).not.toBeInTheDocument();
    respondWithResults();
    await changeAddressFromOutside('/search?query=none');
    expect(await screen.findByText(/맞는 결과가 없어요/)).toBeVisible();
    expect(screen.queryByRole('list', { name: '추천 검색어' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '다시 시도' })).not.toBeInTheDocument();

    fetchMock.mockImplementation(respondWithMatchingPost);
    await setupUser().type(getSearchInput(), 'db');
    await passTime(SEARCH_DELAY_MS);
    await announceAddress();
    expect(await findResult('nonedb 입문')).toBeVisible();
  });

  it('검색어를 이어서 쓰는 동안에는 찾지 않고, 멈춘 지 300ms 뒤에 방문 기록을 늘리지 않고 한 번만 찾는다', async () => {
    const user = setupUser();
    await openSearch('/search');
    const historyLength = window.history.length;

    await user.click(getSearchInput());
    for (const character of 'postgresql') {
      await passTime(100);
      await user.keyboard(character);
    }
    await passTime(SEARCH_DELAY_MS - 1);
    await announceAddress();

    expect(getAddress()).toBe('/search');
    expect(getSearchedKeywords()).toEqual([]);

    await passTime(1);
    expect(getAddress()).toBe('/search?query=postgresql');

    await announceAddress();
    expect(await findResult('postgresql 입문')).toBeVisible();
    await passTime(1000);

    expect(getSearchedKeywords()).toEqual(['postgresql']);
    expect(window.history).toHaveLength(historyLength);
  });

  it('"검색어 지우기"를 누르면 기다리지 않고 처음 안내로 돌아가 바로 다시 쓸 수 있다', async () => {
    const user = setupUser();
    await openSearch('/search?query=postgresql');

    await user.click(screen.getByRole('button', { name: '검색어 지우기' }));

    expect(getAddress()).toBe('/search');
    await announceAddress();
    expect(screen.getByText(EMPTY_STATE_TITLE)).toBeVisible();
    expect(screen.getByRole('textbox', { name: '검색어' })).toHaveValue('');
    expect(screen.getByRole('textbox', { name: '검색어' })).toHaveFocus();
  });

  it('찾기 전에 검색어를 지우면 시간이 지나도 지운 검색어를 찾지 않는다', async () => {
    const user = setupUser();
    await openSearch('/search');

    await user.type(getSearchInput(), 'postgresql');
    await passTime(SEARCH_DELAY_MS - 1);
    await user.click(screen.getByRole('button', { name: '검색어 지우기' }));
    await passTime(1000);

    expect(getAddress()).toBe('/search');
  });

  it('찾기 전에 화면을 떠나면 시간이 지나도 옮겨 간 화면의 주소를 덮어쓰지 않는다', async () => {
    const user = setupUser();
    const { unmount } = await openSearch('/search');
    await user.type(getSearchInput(), 'post');
    await passTime(SEARCH_DELAY_MS);
    // 입력하는 동안 찾는 기능이 켜져 있어야 아래 확인에 뜻이 있다.
    expect(getAddress()).toBe('/search?query=post');

    await user.type(getSearchInput(), 'gres');
    unmount();
    await changeAddressFromOutside('/posts');
    await passTime(1000);

    expect(getAddress()).toBe('/posts');
  });

  it('찾기 전에 다른 화면으로 가는 링크를 누르면 다음 화면이 늦게 열려도 주소를 바꾸지 않는다', async () => {
    const user = setupUser();
    await openSearch('/search');
    // 이동을 막아, 링크를 눌렀지만 다음 화면이 아직 열리지 않은 때를 만든다.
    render(
      <Link href="/posts" onNavigate={(event) => event.preventDefault()}>
        게시글
      </Link>,
    );
    await user.type(getSearchInput(), 'post');
    await passTime(SEARCH_DELAY_MS);
    expect(getAddress()).toBe('/search?query=post');

    await user.type(getSearchInput(), 'gres');
    await passTime(SEARCH_DELAY_MS - 1);
    await user.click(screen.getByRole('link', { name: '게시글' }));
    await passTime(1000);

    expect(getAddress()).toBe('/search?query=post');
  });

  it('찾기 전에 뒤로 가면 앞 화면이 늦게 열려도 그 주소를 덮어쓰지 않는다', async () => {
    const user = setupUser();
    window.history.pushState(null, '', '/posts');
    await openSearch('/search');
    await user.type(getSearchInput(), 'post');
    await passTime(SEARCH_DELAY_MS);
    expect(getAddress()).toBe('/search?query=post');

    await user.type(getSearchInput(), 'gres');
    window.history.back();
    await passTime(SEARCH_DELAY_MS - 1);
    expect(getAddress()).toBe('/posts');
    await passTime(1000);

    expect(getAddress()).toBe('/posts');
  });

  it('메뉴의 "검색"이나 뒤로 가기로 주소가 바뀌면 입력칸과 결과가 새 주소를 따른다', async () => {
    await openSearch('/search?query=postgresql');
    expect(getSearchInput()).toHaveValue('postgresql');
    expect(await findResult('postgresql 입문')).toBeVisible();

    await changeAddressFromOutside('/search');

    expect(getSearchInput()).toHaveValue('');
    expect(screen.getByText(EMPTY_STATE_TITLE)).toBeVisible();
    expect(queryResult('postgresql 입문')).not.toBeInTheDocument();

    await changeAddressFromOutside('/search?query=postgresql');

    expect(getSearchInput()).toHaveValue('postgresql');
    expect(await findResult('postgresql 입문')).toBeVisible();
  });

  it('찾기 전에 주소가 밖에서 바뀌면 쓰던 검색어를 버리고 새 주소의 검색어를 찾는다', async () => {
    const user = setupUser();
    await openSearch('/search');

    await user.type(getSearchInput(), 'react');
    await passTime(SEARCH_DELAY_MS - 1);
    await changeAddressFromOutside('/search?query=kotlin');
    expect(getSearchInput()).toHaveValue('kotlin');
    await passTime(1000);
    await announceAddress();

    expect(getAddress()).toBe('/search?query=kotlin');
    expect(getSearchInput()).toHaveValue('kotlin');
    expect(queryResult('kotlin 입문')).toBeVisible();
    expect(getSearchedKeywords()).toEqual(['kotlin']);
  });

  it('찾는 사이에 이어 쓴 글자는 지워지지 않는다', async () => {
    const user = setupUser();
    await openSearch('/search');

    await user.type(getSearchInput(), 'post');
    await passTime(SEARCH_DELAY_MS);
    expect(getAddress()).toBe('/search?query=post');
    await user.type(getSearchInput(), 'gres');
    await announceAddress();

    expect(getSearchInput()).toHaveValue('postgres');
  });

  it('낱말 뒤에 공백을 쓰고 멈춰도 공백이 남아 다음 낱말을 이어 쓸 수 있다', async () => {
    const user = setupUser();
    await openSearch('/search');

    await user.type(getSearchInput(), 'react ');
    await passTime(SEARCH_DELAY_MS);
    expect(getAddress()).toBe('/search?query=react');
    await announceAddress();
    expect(getSearchInput()).toHaveValue('react ');

    await user.type(getSearchInput(), 'query');
    await passTime(SEARCH_DELAY_MS);
    await announceAddress();

    expect(getSearchInput()).toHaveValue('react query');
    expect(await findResult('react query 입문')).toBeVisible();
  });

  it('공백만 쓰면 찾지 않고 처음 안내를 그대로 보인다', async () => {
    const user = setupUser();
    await openSearch('/search');

    await user.type(getSearchInput(), '   ');
    await passTime(1000);
    await announceAddress();

    expect(screen.getByText(EMPTY_STATE_TITLE)).toBeVisible();
    expect(getSearchedKeywords()).toEqual([]);
  });

  it('엔터를 누르면 화면을 옮기지 않고 입력칸의 포커스만 풀린다', async () => {
    const user = setupUser();
    await openSearch('/search');
    await user.type(getSearchInput(), 'postgresql');
    expect(getSearchInput()).toHaveFocus();

    await user.keyboard('{Enter}');

    expect(mockPush).not.toHaveBeenCalled();
    expect(getSearchInput()).not.toHaveFocus();
  });

  it('한 글자로도 새 검색 API로 찾고, 결과 줄 전체가 그 글로 가는 링크다', async () => {
    await openSearch('/search?query=C&tab=posts');

    expect(await findResult('C 입문')).toHaveAttribute('href', `/posts/${createSearchPost().id}`);
    const { pathname, search } = new URL(String(fetchMock.mock.lastCall?.[0]), 'https://api.example.com');
    expect(`${pathname}${search}`).toBe('/open-api/search/posts?keyword=C&size=20');
  });

  it('발췌의 잘린 쪽에 말줄임표를 붙이고, 이름과 발췌에서 맞는 글자만 강조한다', async () => {
    const excerpt = { text: '커널이 5.1 이상이면 io_uring을 쓴다', isCutAtStart: true, isCutAtEnd: true };
    respondWithResults(createSearchPost({ title: 'IO_URING 써 보기', excerpt }));
    await openSearch('/search?query=io_uring&tab=posts');

    const row = await getResultRow();
    const snippet = row.getByTestId('search-result-snippet');
    expect(snippet.textContent).toBe('… 커널이 5.1 이상이면 io_uring을 쓴다 …');
    expect(row.getAllByRole('mark').map((mark) => mark.textContent)).toEqual(['IO_URING', 'io_uring']);
  });

  it('자르지 않은 발췌에는 말줄임표가 없고, 발췌가 없으면 설명 줄이 없다', async () => {
    const excerpt = { text: '짧은 본문', isCutAtStart: false, isCutAtEnd: false };
    respondWithResults(createSearchPost({ id: 'short', excerpt }), createSearchPost({ id: 'empty', excerpt: null }));
    await openSearch('/search?query=커넥션&tab=posts');

    const snippets = await screen.findAllByTestId('search-result-snippet');
    expect(snippets.map((snippet) => snippet.textContent)).toEqual(['짧은 본문']);
    expect(screen.getAllByRole('link')).toHaveLength(2);
  });

  it('제목에 든 태그는 글자 그대로 보인다', async () => {
    respondWithResults(createSearchPost({ title: '<b>글자</b>' }));
    await openSearch('/search?query=글자&tab=posts');

    expect(await screen.findByRole('link')).toHaveTextContent('<b>글자</b>');
  });

  it('개인 글은 글쓴이의 블로그를, 조직 글은 조직을 읽는 시간과 함께 강조 없이 보인다', async () => {
    respondWithResults(
      createSearchPost({ id: 'personal', authorName: '김디비', readingMinutes: 3 }),
      createSearchPost({ id: 'organization', organizationName: '운영 DB 길드', readingMinutes: 9 }),
    );
    await openSearch('/search?query=분&tab=posts');

    expect(await screen.findByText('김디비 블로그 · 3분 읽기')).toBeVisible();
    expect(screen.getByText('운영 DB 길드 · 9분 읽기')).toBeVisible();
  });

  it.each(['', '&tab=posts'])(
    '처음 읽는 동안 자리를 채우고, 검색어를 바꾸면 앞 결과를 흐리게 남긴다(%s)',
    async (tab) => {
      holdResponses();
      await openSearch(`/search?query=react${tab}`);
      expect(screen.getByRole('status', { name: LOADING_LABEL })).toBeVisible();

      fetchMock.mockImplementation(respondWithMatchingPost);
      await changeAddressFromOutside(`/search?query=postgresql${tab}`);
      expect(await findResult('postgresql 입문')).toBeVisible();
      expect(screen.getByTestId('search-results-posts')).not.toHaveClass('opacity-60');

      holdResponses();
      await changeAddressFromOutside(`/search?query=kotlin${tab}`);
      expect(queryResult('postgresql 입문')).toBeVisible();
      expect(getChipNames()).toEqual([
        '전체, 결과 1개',
        '글, 결과 1개',
        '링크, 결과 0개',
        '방, 결과 0개',
        '조직, 결과 0개',
        '사람, 결과 0개',
      ]);
      expect(screen.getByTestId('search-results-posts')).toHaveClass('opacity-60');
    },
  );

  it.each(['', '&tab=posts'])(
    '맞는 결과가 없으면 알리고, 검색어를 바꾸면 새 답 전에는 없다고 하지 않는다(%s)',
    async (tab) => {
      respondWithResults();
      await openSearch(`/search?query=없는낱말${tab}`);
      expect(await screen.findByText('‘없는낱말’에 맞는 결과가 없어요')).toBeVisible();
      expect(screen.getByText('다른 낱말로 찾아보세요.')).toBeVisible();

      holdResponses();
      await changeAddressFromOutside(`/search?query=새낱말${tab}`);

      expect(screen.getByRole('status', { name: LOADING_LABEL })).toBeVisible();
      expect(screen.queryByText(/맞는 결과가 없어요/)).not.toBeInTheDocument();
    },
  );

  it.each(['', '&tab=posts'])('결과를 받지 못하면 알리고, "다시 시도"를 누르면 다시 찾는다(%s)', async (tab) => {
    const user = setupUser();
    respondWithFailure();
    await openSearch(`/search?query=postgresql${tab}`);
    expect(await screen.findByText(LOAD_ERROR_TITLE)).toBeVisible();

    fetchMock.mockImplementation(respondWithMatchingPost);
    await user.click(screen.getByRole('button', { name: '다시 시도' }));

    expect(await findResult('postgresql 입문')).toBeVisible();
    expect(screen.queryByText(LOAD_ERROR_TITLE)).not.toBeInTheDocument();
  });

  it('주소의 검색어가 100자를 넘으면 찾지 않고 길이를 알린다', async () => {
    await openSearch(`/search?query=${'가'.repeat(101)}`);

    expect(screen.getByText('검색어는 100자까지 쓸 수 있어요.')).toBeVisible();
    expect(screen.queryByRole('button', { name: /^전체/ })).not.toBeInTheDocument();
    expect(getSearchedKeywords()).toEqual([]);
  });

  it('목록 끝이 계속 보이면 마지막 쪽까지 이어서 부르고, 두 쪽에 걸쳐 온 글은 한 번만 보인다', async () => {
    const listEnd = watchListEnd();
    const pages = [createPage([FIRST_POST], '2'), createPage([FIRST_POST, SECOND_POST], '3')];
    respondWithPages(pages, () => createPage([THIRD_POST]));
    await openSearch('/search?query=글&tab=posts');
    expect(await findResult('첫 글')).toBeVisible();
    expect(getRequestedCursors()).toEqual([null]);

    await listEnd.enter();
    await passTime(1000);

    expect(getRequestedCursors()).toEqual([null, '2', '3']);
    expect(screen.getAllByRole('link')).toHaveLength(3);
  });

  it('목록 끝이 보인다는 신호가 연달아 와도 다음 쪽은 한 번만 부른다', async () => {
    const listEnd = watchListEnd();
    respondWithPages([createPage([FIRST_POST], '2')], () => new Promise(() => {}));
    await openSearch('/search?query=글&tab=posts');
    await findResult('첫 글');

    await listEnd.enter();
    await listEnd.enter();

    expect(getRequestedCursors()).toEqual([null, '2']);
  });

  it('다음 쪽을 받지 못하면 보이던 결과를 두고, 목록 끝이 나갔다가 다시 들어올 때 한 번 다시 부른다', async () => {
    const listEnd = watchListEnd();
    respondWithPages([createPage([FIRST_POST], '2')], () => createResponse({ message: '서버 오류' }, 500));
    await openSearch('/search?query=글&tab=posts');
    await findResult('첫 글');

    await listEnd.enter();
    await passTime(1000);
    expect(getRequestedCursors()).toEqual([null, '2']);
    expect(queryResult('첫 글')).toBeVisible();
    expect(screen.queryByText(LOAD_ERROR_TITLE)).not.toBeInTheDocument();

    await listEnd.leave();
    expect(getRequestedCursors()).toEqual([null, '2']);
    await listEnd.enter();
    await passTime(1000);
    expect(getRequestedCursors()).toEqual([null, '2', '2']);
  });

  it('조직 탭의 주소로 열면 로고나 이름 첫 글자, 멤버와 팔로워 수를 보이고 그 조직으로 가며, 로고를 받지 못하면 첫 글자를 보인다', async () => {
    const logoUrl = 'https://cdn.example.com/organizations/logo.png';
    respondWithResults(
      createSearchOrganization(),
      createSearchOrganization({ id: 'logo', name: 'DB 모임', logoUrl, memberCount: 1204 }),
    );
    await openSearch('/search?query=db&tab=orgs');

    const rows = within(await screen.findByTestId('search-results-orgs')).getAllByRole('link');
    expect(rows[0]).toHaveAttribute('href', `/orgs/${createSearchOrganization().id}`);
    expect(within(rows[0]).getByText('운')).toBeVisible();
    expect(within(rows[0]).getByText('멤버 4명 · 팔로워 812')).toBeVisible();
    expect(within(rows[1]).getByText('멤버 1,204명 · 팔로워 812')).toBeVisible();
    expect(rows[1].querySelector('img')?.src).toContain(encodeURIComponent(logoUrl));
    expect(getRequestedPaths()).toEqual([SUMMARY_PATH, '/open-api/search/organizations']);
    fireEvent.error(rows[1].querySelector('img')!);
    expect(within(rows[1]).getByText('D')).toBeVisible();
  });

  it('사람 탭의 주소로 열면 사진, 아이디, 팔로워 수를 보이고 그 프로필로 가며, 사진을 받지 못하면 첫 글자를 보인다', async () => {
    const user = createSearchUser({ profileImageUrl: 'https://cdn.example.com/users/profile.png' });
    respondWithResults(user);
    await openSearch('/search?query=김&tab=people');

    const row = within(await screen.findByTestId('search-results-people')).getByRole('link');
    expect(row).toHaveAttribute('href', `/users/${user.user.id}`);
    expect(within(row).getByText('@dbmin · 팔로워 1,204')).toBeVisible();
    expect(getRequestedPaths()).toEqual([SUMMARY_PATH, '/open-api/search/users']);
    const photo = row.querySelector('img')!;
    expect(row).not.toHaveTextContent('김김디비');

    fireEvent.error(photo);
    expect(row).toHaveTextContent('김김디비');
  });

  it.each([
    { tab: 'orgs', createResult: (id: string) => createSearchOrganization({ id }) },
    { tab: 'people', createResult: (id: string) => createSearchUser({ id }) },
  ])('$tab 탭도 다음 쪽을 이어 보이고 두 쪽에 걸쳐 온 것은 한 번만 보인다', async ({ tab, createResult }) => {
    const listEnd = watchListEnd();
    respondWithPages([createPage([createResult('first')], '2')], () =>
      createPage([createResult('first'), createResult('second')]),
    );
    await openSearch(`/search?query=db&tab=${tab}`);
    await screen.findByRole('link');

    await listEnd.enter();
    await listEnd.enter();
    await passTime(0);

    expect(screen.getAllByRole('link')).toHaveLength(2);
    expect(getRequestedCursors()).toEqual([null, '2']);
  });

  it('링크 줄은 도메인의 첫 글자와 정규 주소를 보이고 링크 화면으로 간다', async () => {
    const link = createSearchLink();
    respondWithResults(link);
    await openSearch('/search?query=pg&tab=links');

    const row = await screen.findByRole('link');
    expect(row).toHaveAttribute('href', `/links/${link.id}`);
    expect(within(row).getByText('P')).toBeVisible();
    expect(within(row).getByText('postgresql.org/docs/18/release-18.html')).toBeVisible();
    expect(getRequestedPaths()).toContain('/open-api/search/links');
  });

  it('방 줄은 표지에만 #을 붙이고 멤버 수를 보이며 방으로 간다', async () => {
    const room = createSearchRoom();
    respondWithResults(room);
    await openSearch('/search?query=db&tab=rooms');

    const row = await screen.findByRole('link');
    expect(row).toHaveAttribute('href', `/rooms/${room.id}`);
    expect(within(row).getByText('#')).toBeVisible();
    expect(within(row).getByText(room.name)).toBeVisible();
    expect(within(row).getByText('멤버 1,284명')).toBeVisible();
    expect(getRequestedPaths()).toContain('/open-api/search/rooms');
  });

  it('전체는 다섯 종류를 순서대로 세고 가장 잘 맞는 방을 맨 위에 보인다', async () => {
    const room = createSearchRoom();
    respondWithSummary({
      bestMatchType: 'ROOM',
      posts: { totalCount: 1, content: [FIRST_POST] },
      links: { totalCount: 1, content: [createSearchLink()] },
      rooms: { totalCount: 1, content: [room] },
      organizations: { totalCount: 1, content: [createSearchOrganization()] },
      users: { totalCount: 1, content: [createSearchUser()] },
    });
    await openSearch('/search?query=db');

    const best = await screen.findByRole('region', { name: '가장 잘 맞는 결과' });
    expect(within(best).getByRole('link')).toHaveAttribute('href', `/rooms/${room.id}`);
    expect(getChipNames()).toEqual([
      '전체, 결과 5개',
      '글, 결과 1개',
      '링크, 결과 1개',
      '방, 결과 1개',
      '조직, 결과 1개',
      '사람, 결과 1개',
    ]);
  });

  it('링크 검색으로 들어와 검색어를 쓰면 링크 탭에서 찾는다', async () => {
    respondWithResults(createSearchLink());
    await openSearch('/search?tab=links');
    expect(getSearchInput()).toHaveValue('');
    expect(getSearchInput()).toHaveAttribute('placeholder', '글, 링크, 방, 조직, 사람 검색');

    await setupUser().type(getSearchInput(), 'pg');
    await passTime(SEARCH_DELAY_MS);
    await announceAddress();

    expect(getChip('링크')).toHaveAttribute('aria-pressed', 'true');
    expect(await screen.findByTestId('search-results-links')).toBeVisible();
    expect(getAddress()).toBe('/search?query=pg&tab=links');
  });

  it('모르는 탭의 주소로 열면 전체 탭을 보인다', async () => {
    await openSearch('/search?query=db&tab=unknown');

    expect(await findResult('db 입문')).toBeVisible();
    expect(getChip('전체')).toHaveAttribute('aria-pressed', 'true');
  });

  it('탭만 있는 주소에서 글자를 쓰거나 고치면 그 탭에서 찾고, 지우면 전체로 돌아간다', async () => {
    const user = setupUser();
    respondWithResults(createSearchOrganization());
    const typeAndSearch = async (text: string) => {
      await user.type(getSearchInput(), text);
      await passTime(SEARCH_DELAY_MS);
      const address = getAddress();
      await announceAddress();
      return address;
    };
    await openSearch('/search?tab=orgs');
    expect(screen.getByText(EMPTY_STATE_TITLE)).toBeVisible();
    expect(screen.getByText('글, 링크, 방, 조직, 사람을 한 번에 찾아요.')).toBeVisible();
    expect(getSearchInput()).toHaveAttribute('placeholder', '글, 링크, 방, 조직, 사람 검색');
    expect(screen.queryByRole('button', { name: /^전체/ })).not.toBeInTheDocument();

    expect(await typeAndSearch('db')).toBe('/search?query=db&tab=orgs');
    expect(await typeAndSearch('a')).toBe('/search?query=dba&tab=orgs');
    expect(getRequestedPaths().filter((requestedPath) => requestedPath !== SUMMARY_PATH)).toEqual([
      '/open-api/search/organizations',
      '/open-api/search/organizations',
    ]);

    await user.click(screen.getByRole('button', { name: '검색어 지우기' }));
    expect(getAddress()).toBe('/search');
    await announceAddress();
    expect(await typeAndSearch('db')).toBe('/search?query=db');
  });

  it('찾기 전에 주소의 탭만 밖에서 바뀌어도 쓰던 글자를 버리고 새 주소를 따른다', async () => {
    const user = setupUser();
    respondWithResults();
    await openSearch('/search?query=db&tab=orgs');
    await user.type(getSearchInput(), 'a');

    await changeAddressFromOutside('/search?query=db');
    await passTime(1000);

    expect(getSearchInput()).toHaveValue('db');
    expect(getAddress()).toBe('/search?query=db');
  });

  it('칩에 종류별 수를 보이고, 전체 탭은 결과가 있는 종류만 묶어 세 개보다 많을 때 "모두 보기"를 둔다', async () => {
    respondWithSummary({
      posts: { totalCount: 5, content: [FIRST_POST, SECOND_POST, THIRD_POST] },
      organizations: { totalCount: 1, content: [createSearchOrganization()] },
    });
    await openSearch('/search?query=db');

    const posts = within(await screen.findByRole('region', { name: '글' }));
    expect(getChipNames()).toEqual([
      '전체, 결과 6개',
      '글, 결과 5개',
      '링크, 결과 0개',
      '방, 결과 0개',
      '조직, 결과 1개',
      '사람, 결과 0개',
    ]);
    expect(posts.getAllByRole('link')).toHaveLength(3);
    expect(posts.getByRole('button', { name: '글 5개 모두 보기' })).toBeVisible();
    const organizations = within(screen.getByRole('region', { name: '조직' }));
    expect(organizations.getAllByRole('link')).toHaveLength(1);
    expect(organizations.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: '사람' })).not.toBeInTheDocument();
    expect(getRequestedPaths()).toEqual([SUMMARY_PATH]);
  });

  it('"모두 보기"와 칩으로 탭을 오가면 주소가 바뀌고 맨 위로 가며, 묶음을 다시 부르거나 방문 기록을 늘리지 않는다', async () => {
    const user = setupUser();
    respondWithSummary({ posts: { totalCount: 5, content: [FIRST_POST, SECOND_POST, THIRD_POST] } });
    await openSearch('/search?query=db');
    const historyLength = window.history.length;

    await user.click(await screen.findByRole('button', { name: '글 5개 모두 보기' }));
    expect(getAddress()).toBe('/search?query=db&tab=posts');
    await announceAddress();
    expect(getChip('글')).toHaveAttribute('aria-pressed', 'true');
    expect(mockScrollTo).toHaveBeenLastCalledWith({ top: 0 });

    // 고른 칩을 다시 눌러도 그대로 남는다.
    await user.click(getChip('글'));
    expect(getAddress()).toBe('/search?query=db&tab=posts');

    await user.click(getChip('전체'));
    expect(getAddress()).toBe('/search?query=db');
    await announceAddress();

    expect(getChip('전체')).toHaveAttribute('aria-pressed', 'true');
    expect(getChip('글')).toHaveAttribute('aria-pressed', 'false');
    expect(mockScrollTo).toHaveBeenCalledTimes(3);
    expect(getRequestedPaths()).toEqual([SUMMARY_PATH, '/open-api/search/posts']);
    expect(window.history).toHaveLength(historyLength);
  });

  it('"모두 보기"를 키보드로 누르면 사라진 버튼 대신 열린 탭의 칩에 포커스가 간다', async () => {
    const user = setupUser();
    const users = ['first-user', 'second-user', 'third-user'].map((id) => createSearchUser({ id }));
    respondWithSummary({ users: { totalCount: 5, content: users } });
    await openSearch('/search?query=db');
    const showAllButton = await screen.findByRole('button', { name: '사람 5개 모두 보기' });

    showAllButton.focus();
    await user.keyboard('{Enter}');
    await announceAddress();

    expect(showAllButton).not.toBeInTheDocument();
    expect(getChip('사람')).toHaveFocus();
    expect(getChip('사람')).toHaveAttribute('aria-pressed', 'true');
  });

  it('지운 글은 묶음을 다시 읽는 답이 오기 전에도 전체 탭과 칩의 수에서 빠진다', async () => {
    respondWithSummary({ posts: { totalCount: 2, content: [FIRST_POST, SECOND_POST] } });
    const queryClient = createSearchQueryClient();
    await openSearch('/search?query=db', queryClient);
    expect(await findResult('첫 글')).toBeVisible();
    holdResponses();

    // 삭제의 답은 검색 화면으로 돌아온 뒤에도 올 수 있다.
    act(() => void removeCachedPost(queryClient, FIRST_POST.id));
    await passTime(0);

    expect(queryResult('첫 글')).not.toBeInTheDocument();
    expect(queryResult('둘째 글')).toBeVisible();
    expect(getChip('글')).toHaveAccessibleName('글, 결과 1개');
    expect(getRequestedPaths()).toEqual([SUMMARY_PATH, SUMMARY_PATH]);
  });

  it('글자를 쓰고 300ms가 지나기 전에 칩을 누르면 기다리지 않고 새 글자로 그 종류를 찾는다', async () => {
    const user = setupUser();
    respondWithResults();
    await openSearch('/search?query=d');

    await user.type(getSearchInput(), 'b');
    await user.click(getChip('조직'));
    expect(getAddress()).toBe('/search?query=db&tab=orgs');
    await announceAddress();
    await passTime(1000);
    await announceAddress();

    expect(getAddress()).toBe('/search?query=db&tab=orgs');
    expect(getSearchInput()).toHaveValue('db');
    expect(getRequestedPaths()).toEqual([SUMMARY_PATH, SUMMARY_PATH, '/open-api/search/organizations']);
    expect(getSearchedKeywords()).toEqual(['d', 'db', 'db']);
  });

  it('묶음을 받지 못하면 칩에 수가 없고 전체 탭에서 알리지만, 종류 탭의 목록은 보인다', async () => {
    const user = setupUser();
    respondSeparately(
      () => createResponse({ message: '서버 오류' }, 500),
      () => createPage([FIRST_POST]),
    );
    await openSearch('/search?query=db');
    expect(await screen.findByText(LOAD_ERROR_TITLE)).toBeVisible();
    expect(screen.getByRole('button', { name: '다시 시도' })).toBeVisible();
    expect(getChipNames()).toEqual(['전체', '글', '링크', '방', '조직', '사람']);

    await user.click(getChip('글'));
    await announceAddress();

    expect(await findResult('첫 글')).toBeVisible();
    expect(screen.queryByText(LOAD_ERROR_TITLE)).not.toBeInTheDocument();
  });

  it('전체 탭 맨 위에 가장 잘 맞는 결과를 카드 전체가 링크인 한 칸으로 보이고, 묶음에도 그대로 두며, 종류 칩을 고르면 사라진다', async () => {
    const user = setupUser();
    const excerpt = { text: '운영 DB를 함께 봐요', isCutAtStart: false, isCutAtEnd: false };
    const organization = createSearchOrganization({ excerpt });
    const organizations = [organization, createSearchOrganization({ id: 'second', name: 'DB 모임' })];
    const summary = createSearchSummary({
      posts: { totalCount: 1, content: [FIRST_POST] },
      organizations: { totalCount: 2, content: organizations },
    });
    respondSeparately(
      () => createResponse({ data: { ...summary, bestMatchType: 'ORGANIZATION' } }),
      () => createPage(organizations),
    );
    await openSearch('/search?query=운영');
    const findBestResult = async () => within(await screen.findByRole('region', { name: '가장 잘 맞는 결과' }));

    const card = (await findBestResult()).getByRole('link');
    expect(card).toHaveAttribute('href', `/orgs/${organization.id}`);
    expect(card).toHaveTextContent('운영 DB 길드');
    expect(within(card).getByText('조직')).toBeVisible();
    expect(within(card).getByText('멤버 4명 · 팔로워 812')).toBeVisible();
    // 카드에는 설명과 검색어 강조가 없다.
    expect(card).not.toHaveTextContent('함께 봐요');
    expect(within(card).queryByRole('mark')).not.toBeInTheDocument();
    const headings = screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent);
    expect(headings).toEqual(['가장 잘 맞는 결과', '글', '조직']);
    const organizationGroup = within(screen.getByRole('region', { name: '조직' }));
    expect(organizationGroup.getByRole('link', { name: /운영 DB 길드/ })).toHaveAttribute(
      'href',
      `/orgs/${organization.id}`,
    );
    expect(getRequestedPaths()).toEqual([SUMMARY_PATH]);

    await user.click(getChip('조직'));
    await announceAddress();

    expect(await screen.findByTestId('search-results-orgs')).toBeVisible();
    expect(screen.queryByRole('region', { name: '가장 잘 맞는 결과' })).not.toBeInTheDocument();
    expect(getRequestedPaths()).toEqual([SUMMARY_PATH, '/open-api/search/organizations']);

    await user.click(getChip('전체'));
    await announceAddress();
    expect((await findBestResult()).getByRole('link')).not.toHaveClass('opacity-60');
    holdResponses();
    await changeAddressFromOutside('/search?query=길드');

    expect((await findBestResult()).getByRole('link')).toHaveClass('opacity-60');
  });

  it('고른 종류에 결과가 없으면 결과가 가장 많은 종류를 여는 버튼 하나를 두고, 누르면 그 탭을 맨 위부터 보인다', async () => {
    const user = setupUser();
    const people = [createSearchUser({ id: 'first-user' }), createSearchUser({ id: 'second-user' })];
    const summary = createSearchSummary({
      posts: { totalCount: 1, content: [FIRST_POST] },
      users: { totalCount: 2, content: people },
    });
    fetchMock.mockImplementation(async (url) => {
      if (getPath(url) === SUMMARY_PATH) return createResponse({ data: summary });
      return createPage(getPath(url) === '/open-api/search/users' ? people : []);
    });
    await openSearch('/search?query=db');
    await screen.findByRole('region', { name: '글' });

    await user.click(getChip('조직'));
    await announceAddress();

    expect(await screen.findByText('‘db’에 맞는 결과가 없어요')).toBeVisible();
    expect(screen.getByText('다른 종류에서는 결과를 찾았어요.')).toBeVisible();
    const suggestions = screen.getAllByRole('button', { name: /개 보기$/ });
    expect(suggestions.map((button) => button.textContent)).toEqual(['사람 결과 2개 보기']);
    mockScrollTo.mockClear();

    await user.click(suggestions[0]);

    expect(getAddress()).toBe('/search?query=db&tab=people');
    expect(mockScrollTo).toHaveBeenCalledWith({ top: 0 });
    await announceAddress();
    expect(getChip('사람')).toHaveAttribute('aria-pressed', 'true');
    // 누른 버튼은 화면이 바뀌며 사라진다.
    expect(getChip('사람')).toHaveFocus();
    expect(await screen.findByTestId('search-results-people')).toBeVisible();
    expect(getRequestedPaths()).toEqual([SUMMARY_PATH, '/open-api/search/organizations', '/open-api/search/users']);
  });

  it('묶음을 받지 못하면 결과가 없는 탭은 버튼 없이 다른 낱말을 권한다', async () => {
    respondSeparately(
      () => createResponse({ message: '서버 오류' }, 500),
      () => createPage([]),
    );
    await openSearch('/search?query=db&tab=orgs');

    expect(await screen.findByText('‘db’에 맞는 결과가 없어요')).toBeVisible();
    expect(screen.getByText('다른 낱말로 찾아보세요.')).toBeVisible();
    expect(screen.queryByRole('button', { name: /개 보기$/ })).not.toBeInTheDocument();
  });

  it('검색어를 바꾼 뒤 새 수를 받기 전에는 앞 검색어의 수로 다른 종류를 권하지 않는다', async () => {
    const summary = createSearchSummary({ posts: { totalCount: 1, content: [FIRST_POST] } });
    // kotlin은 목록이 먼저 오고 묶음은 끝내 답하지 않는다.
    fetchMock.mockImplementation(async (url) => {
      if (getPath(url) !== SUMMARY_PATH) return createPage([]);
      return getKeyword(url) === 'db' ? createResponse({ data: summary }) : new Promise<Response>(() => {});
    });
    const expectNoSuggestion = async () => {
      expect(await screen.findByText('‘kotlin’에 맞는 결과가 없어요')).toBeVisible();
      expect(screen.getByText('다른 낱말로 찾아보세요.')).toBeVisible();
      expect(screen.queryByRole('button', { name: /개 보기$/ })).not.toBeInTheDocument();
    };
    await openSearch('/search?query=kotlin&tab=orgs');
    await expectNoSuggestion();
    await changeAddressFromOutside('/search?query=db&tab=orgs');
    expect(await screen.findByRole('button', { name: '글 결과 1개 보기' })).toBeVisible();

    // 받아 둔 목록이 바로 보이므로 화면이 자리 표시를 거치지 않는다.
    await changeAddressFromOutside('/search?query=kotlin&tab=orgs');

    await expectNoSuggestion();
  });

  it('받아 둔 묶음에 지금 보는 종류의 수가 남아 있어도 그 종류는 권하지 않는다', async () => {
    const summary = createSearchSummary({
      posts: { totalCount: 1, content: [FIRST_POST] },
      organizations: { totalCount: 3, content: [createSearchOrganization()] },
    });
    respondSeparately(
      () => createResponse({ data: summary }),
      () => createPage([]),
    );
    await openSearch('/search?query=db&tab=orgs');

    expect(await screen.findByRole('button', { name: /개 보기$/ })).toHaveTextContent('글 결과 1개 보기');
  });
});
