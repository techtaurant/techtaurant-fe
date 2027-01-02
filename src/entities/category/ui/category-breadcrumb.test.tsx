import { render, screen, within } from '@testing-library/react';

import { CategoryBreadcrumb } from '@/entities/category/ui/category-breadcrumb';

const OWNER = { label: '운영 DB 길드', href: '/orgs/1' };

const getLinks = () => {
  const breadcrumb = screen.getByRole('navigation', { name: '글 주인과 카테고리' });
  const links = within(breadcrumb).queryAllByRole('link');
  return links.map((link) => [link.textContent, link.getAttribute('href')]);
};

describe('글 주인과 카테고리 경로', () => {
  it('주인과 각 단계가 차례로 있고, 단계를 누르면 주인 화면의 그 카테고리로 간다', () => {
    render(<CategoryBreadcrumb owner={OWNER} categoryPath="PostgreSQL/성능" />);

    expect(getLinks()).toEqual([
      ['운영 DB 길드', '/orgs/1'],
      ['PostgreSQL', '/orgs/1?tab=posts&category=PostgreSQL'],
      ['성능', '/orgs/1?tab=posts&category=PostgreSQL%2F%EC%84%B1%EB%8A%A5'],
    ]);
  });

  it('다섯 단계 경로는 링크가 여섯 개이고 구분 기호는 화면 낭독기에 읽히지 않는다', () => {
    const { container } = render(<CategoryBreadcrumb owner={OWNER} categoryPath="백엔드/링크/정규화/쿼리/추적" />);

    expect(getLinks()).toHaveLength(6);
    const separators = [...container.querySelectorAll('[data-slot="breadcrumb-separator"]')];
    expect(separators.map((separator) => separator.getAttribute('aria-hidden'))).toEqual(Array(5).fill('true'));
  });

  it('카테고리가 없으면 주인 이름 하나만 있다', () => {
    render(<CategoryBreadcrumb owner={OWNER} categoryPath="" />);

    expect(getLinks()).toEqual([['운영 DB 길드', '/orgs/1']]);
  });

  it('단계별 표시 이름을 다듬어도 원본 경로에 있는 공백을 주소에 남긴다', () => {
    render(<CategoryBreadcrumb owner={OWNER} categoryPath="PostgreSQL /성능" />);
    expect(getLinks()).toEqual([
      ['운영 DB 길드', '/orgs/1'],
      ['PostgreSQL', '/orgs/1?tab=posts&category=PostgreSQL%20'],
      ['성능', '/orgs/1?tab=posts&category=PostgreSQL%20%2F%EC%84%B1%EB%8A%A5'],
    ]);
  });
});
