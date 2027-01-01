import { screen, within } from '@testing-library/react';

import { renderPostHeader } from '@/views/post-detail/tests/render-post-header';

const category = { id: 'pg', name: 'postgresql', path: 'database/postgresql', depth: 2, postCount: 1 };
const getPath = () => within(screen.getByRole('navigation', { name: '글 주인과 카테고리' }));

it('조직 글의 경로는 조직과 각 단계까지의 카테고리 글 목록으로 이어진다', () => {
  renderPostHeader({ organization: { id: 'guild', name: '운영 DB 길드' }, category });

  const links = getPath().getAllByRole('link');
  expect(links.map((link) => link.textContent)).toEqual(['운영 DB 길드', 'database', 'postgresql']);
  expect(links.map((link) => link.getAttribute('href'))).toEqual([
    '/orgs/guild',
    '/orgs/guild?tab=posts&category=database',
    '/orgs/guild?tab=posts&category=database%2Fpostgresql',
  ]);
});

it('카테고리가 없는 개인 글의 경로에는 작성자 블로그로 가는 링크만 있다', () => {
  renderPostHeader();

  expect(getPath().getAllByRole('link')).toHaveLength(1);
  expect(getPath().getByRole('link', { name: '작성자 블로그' })).toHaveAttribute('href', '/users/author-id');
});

it('다른 사람의 글 머리에는 목록 링크, 태그, 수정 시각, 팔로우와 차단 메뉴가 없다', () => {
  const article = renderPostHeader({ tags: [{ id: 'tag', name: '맥설정' }], updatedAt: '2026-11-14T00:00:00Z' });

  const header = within(article.querySelector('header')!);
  const title = header.getByRole('heading', { level: 1, name: 'macOS 설정' });
  expect(header.queryByRole('link', { name: '목록' })).toBeNull();
  expect(header.queryByText(/맥설정|수정|팔로우|팔로잉|차단/)).toBeNull();
  expect(article.querySelectorAll('header time')).toHaveLength(1);
  expect(header.queryByRole('button')).toBeNull();
  expect(title).toHaveClass('text-post-title-mobile', 'md:text-post-title');
  expect(within(article).queryByRole('button', { name: '글 관리' })).toBeNull();
});

it('개인 글의 작성자에게는 글 관리 메뉴가 하나 보인다', () => {
  const article = renderPostHeader({ canEdit: true, canDelete: true }, 'author-id');

  expect(within(article).getByRole('button', { name: '글 관리' })).toBeVisible();
});

describe.each([
  { kind: '조직', organization: { id: 'guild', name: '운영 DB 길드' }, owner: '/orgs/guild' },
  { kind: '개인', organization: undefined, owner: '/users/author-id' },
])('$kind 글 머리의 카테고리 링크', ({ organization, owner }) => {
  it.each([
    ['PostgreSQL', '운영'],
    ['PostgreSQL ', '성능'],
    ['java ', ' spring'],
  ])('표시 이름을 다듬어도 "%s/%s"의 부모와 자식 주소에는 원본 공백을 남긴다', (parent, name) => {
    const path = `${parent}/${name}`;
    renderPostHeader({ organization, category: { ...category, name, path } });

    const links = getPath().getAllByRole('link');
    expect(links.slice(1).map((link) => link.textContent)).toEqual([parent.trim(), name.trim()]);
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      owner,
      `${owner}?tab=posts&category=${encodeURIComponent(parent)}`,
      `${owner}?tab=posts&category=${encodeURIComponent(path)}`,
    ]);
  });
});
