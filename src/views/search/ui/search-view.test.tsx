import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Link from 'next/link';
import type * as React from 'react';

import type { PostListItemResponse } from '@/shared/api/generated';
import { SearchView } from '@/views/search/ui/search-view';

const EMPTY_STATE_TITLE = '무엇을 찾고 있나요?';
const SEARCH_DELAY_MS = 300;

const mockPush = jest.fn();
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

const getSearchedKeywords = () => fetchMock.mock.calls.map(([url]) => getKeyword(url));

const createPost = (title: string): PostListItemResponse => ({
  id: 'post-id',
  title,
  content: '',
  readingMinutes: 0,
  authorId: 'author-id',
  authorName: '작성자',
  authorProfileImageUrl: '',
  coauthors: [],
  thumbnailUrl: '',
  hasThumbnail: false,
  isRead: false,
  tags: [],
  viewCount: 0,
  likeCount: 0,
  commentCount: 0,
  seriesCount: 0,
  status: 'PUBLISHED',
  canEdit: false,
  canDelete: false,
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
});

const respondWithMatchingPost = async (url: Parameters<typeof fetch>[0]) =>
  ({
    ok: true,
    status: 200,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ data: { content: [createPost(`${getKeyword(url)} 입문`)], nextCursor: null } }),
  }) as unknown as Response;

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

const openSearch = async (address: string) => {
  await changeAddressFromOutside(address);

  return render(
    <QueryClientProvider client={new QueryClient()}>
      <SearchView />
    </QueryClientProvider>,
  );
};

// 글자를 쓰는 동안 시간이 저절로 흐르지 않게 한다. 흘려보낼 때는 passTime을 부른다.
const setupUser = () => userEvent.setup({ delay: null });

const getSearchInput = () => screen.getByRole('textbox');

describe('검색 화면', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockPush.mockReset();
    fetchMock.mockReset().mockImplementation(respondWithMatchingPost);
    global.fetch = fetchMock;
  });

  afterEach(() => {
    jest.useRealTimers();
    global.fetch = originalFetch;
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
    expect(await screen.findByText('postgresql 입문')).toBeVisible();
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
    expect(await screen.findByText('postgresql 입문')).toBeVisible();

    await changeAddressFromOutside('/search');

    expect(getSearchInput()).toHaveValue('');
    expect(screen.getByText(EMPTY_STATE_TITLE)).toBeVisible();
    expect(screen.queryByText('postgresql 입문')).not.toBeInTheDocument();

    await changeAddressFromOutside('/search?query=postgresql');

    expect(getSearchInput()).toHaveValue('postgresql');
    expect(await screen.findByText('postgresql 입문')).toBeVisible();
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
    expect(screen.getByText('kotlin 입문')).toBeVisible();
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
    expect(await screen.findByText('react query 입문')).toBeVisible();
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
});
