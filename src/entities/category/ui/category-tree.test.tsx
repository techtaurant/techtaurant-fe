import { render, screen, within } from '@testing-library/react';

import { createCategory } from '@/entities/category/testing/create-category';
import { CategoryTree } from '@/entities/category/ui/category-tree';
import type { CategoryResponse } from '@/shared/api/generated';
import { ScrollArea } from '@/shared/ui/scroll-area';

let mockSearch = '';
jest.mock('next/navigation', () => ({
  usePathname: () => '/orgs/org-1',
  useSearchParams: () => new URLSearchParams(mockSearch),
}));

// 스크롤 상자가 부르지만 jsdom에는 없는 기능이다.
Element.prototype.getAnimations ??= () => [];

const SCROLL_BOX_HEIGHT = 100;
const LINK_HEIGHT = 36;

const JAVA_CATEGORIES = [
  createCategory({ id: 'java', name: 'java', path: 'java', postCount: 3 }),
  // 예전에 저장한 경로에는 공백이 남아 있을 수 있다.
  createCategory({ id: 'spring', name: 'spring', path: 'java / spring', parentId: 'java', postCount: 2 }),
  createCategory({ id: 'kotlin', name: 'kotlin', path: 'kotlin', postCount: 1 }),
  createCategory({ id: 'ktor', name: 'ktor', path: 'kotlin/ktor', parentId: 'kotlin', postCount: 1 }),
];

const openAt = (categories: CategoryResponse[], selectedCategoryPath: string) => {
  mockSearch = new URLSearchParams({ tab: 'posts', category: selectedCategoryPath }).toString();
  render(
    <ScrollArea>
      <CategoryTree categories={categories} totalPostCount={12} selectedCategoryPath={selectedCategoryPath} />
    </ScrollArea>,
  );
};

const getLinkNames = () => {
  const links = within(screen.getByRole('navigation', { name: '카테고리' })).getAllByRole('link');
  return links.map((link) => link.getAttribute('aria-label'));
};

const getSelectedLink = () => screen.getByRole('link', { current: 'page' });

// jsdom은 크기를 재지 않는다. 줄이 목록의 처음에서 linkTop만큼 아래에 있고, 상자를 스크롤한 만큼 올라온다고 본다.
const placeLinksAt = (linkTop: number) => {
  jest.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const scrollBox = this.closest('[data-slot="scroll-area-viewport"]');
    if (this === scrollBox) return new DOMRect(0, 0, 200, SCROLL_BOX_HEIGHT);
    return new DOMRect(0, linkTop - (scrollBox?.scrollTop ?? 0), 200, LINK_HEIGHT);
  });
};

describe('카테고리 목록', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('전체 아래에 글이 많은 순서로, 같으면 이름 순서로 늘어놓고 글이 없는 카테고리는 뺀다', () => {
    const postCounts = { kotlin: 3, go: 0, java: 3, rust: 5 };
    const categories = Object.entries(postCounts).map(([name, postCount]) =>
      createCategory({ id: name, name, path: name, postCount }),
    );
    openAt(categories, '');

    expect(getLinkNames()).toEqual(['전체, 글 12개', 'rust, 글 5개', 'java, 글 3개', 'kotlin, 글 3개']);
    expect(getSelectedLink()).toHaveAccessibleName('전체, 글 12개');
  });

  it('고른 경로만 펼치고, 줄을 누르면 다른 쿼리는 두고 카테고리만 바꾼다', () => {
    openAt(JAVA_CATEGORIES, 'java/spring');

    expect(getLinkNames()).toEqual(['전체, 글 12개', 'java, 글 3개', 'spring, 글 2개', 'kotlin, 글 1개']);
    expect(getSelectedLink()).toHaveAccessibleName('spring, 글 2개');
    expect(getSelectedLink()).toHaveAttribute('href', '/orgs/org-1?tab=posts&category=java%2Fspring');
    expect(screen.getByRole('link', { name: 'kotlin, 글 1개' })).toHaveAttribute(
      'href',
      '/orgs/org-1?tab=posts&category=kotlin',
    );
    expect(screen.getByRole('link', { name: '전체, 글 12개' })).toHaveAttribute('href', '/orgs/org-1?tab=posts');
  });

  it('고른 줄이 스크롤 상자 밖에 있으면 문서는 두고 상자만 스크롤해 보이게 한다', () => {
    const scrollIntoView = jest.spyOn(Element.prototype, 'scrollIntoView');
    placeLinksAt(500);
    openAt(JAVA_CATEGORIES, 'java/spring');

    const linkRect = getSelectedLink().getBoundingClientRect();
    expect(linkRect.top).toBeGreaterThanOrEqual(0);
    expect(linkRect.bottom).toBeLessThanOrEqual(SCROLL_BOX_HEIGHT);
    expect(scrollIntoView).not.toHaveBeenCalled();
    expect(document.documentElement.scrollTop).toBe(0);
  });

  it('고른 줄이 이미 보이면 스크롤하지 않는다', () => {
    placeLinksAt(20);
    openAt(JAVA_CATEGORIES, 'java/spring');

    expect(getSelectedLink().getBoundingClientRect().top).toBe(20);
  });

  const branches = [
    createCategory({ id: 'plain', name: 'PostgreSQL', path: 'PostgreSQL', postCount: 1 }),
    createCategory({ id: 'space', name: 'PostgreSQL ', path: 'PostgreSQL ', postCount: 2 }),
    createCategory({ id: 'ops', name: '운영', path: 'PostgreSQL/운영', parentId: 'plain', postCount: 1 }),
    createCategory({ id: 'perf', name: '성능', path: 'PostgreSQL /성능', parentId: 'space', postCount: 2 }),
  ];
  const category = (link: HTMLElement) => new URL((link as HTMLAnchorElement).href).searchParams.get('category');

  it.each([
    ['PostgreSQL', '운영', '성능'],
    ['PostgreSQL ', '성능', '운영'],
    ['PostgreSQL/운영', '운영', '성능'],
    ['PostgreSQL /성능', '성능', '운영'],
  ])('원본 경로 "%s"만 선택하고 그 부모 아래만 펼친다', (path, child, other) => {
    openAt(branches, path);
    expect(category(getSelectedLink())).toBe(path);
    const link = (name: string) => screen.getByRole('link', { name });
    expect(category(link('PostgreSQL, 글 1개'))).toBe('PostgreSQL');
    expect(category(link('PostgreSQL, 글 2개'))).toBe('PostgreSQL ');
    expect(category(screen.getByRole('link', { name: new RegExp(child) }))).toBe(
      child === '운영' ? 'PostgreSQL/운영' : 'PostgreSQL /성능',
    );
    expect(screen.queryByRole('link', { name: new RegExp(other) })).not.toBeInTheDocument();
  });

  it('공백을 빼야만 일치하는 부모가 여럿이면 어느 줄도 선택하거나 펼치지 않는다', () => {
    openAt(branches, ' PostgreSQL');
    expect(screen.queryByRole('link', { current: 'page' })).not.toBeInTheDocument();
    expect(getLinkNames()).toHaveLength(3);
  });

  it('호환 주소로 찾은 하위 경로도 실제 부모 아래에서만 펼친다', () => {
    openAt(branches, 'PostgreSQL/성능');
    expect(getSelectedLink()).toHaveAccessibleName('성능, 글 2개');
    expect(screen.queryByText('운영')).not.toBeInTheDocument();
  });
});
