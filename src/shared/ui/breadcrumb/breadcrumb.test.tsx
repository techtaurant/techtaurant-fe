import { isInaccessible, render, screen, within } from '@testing-library/react';
import Link from 'next/link';
import { Fragment } from 'react';

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbSeparator,
} from '@/shared/ui/breadcrumb';

const CRUMBS = [
  { label: '운영 DB 길드', path: '/orgs/1' },
  { label: 'PostgreSQL', path: '/orgs/1?category=PostgreSQL' },
  { label: '성능', path: '/orgs/1?category=PostgreSQL/성능' },
];

describe('Breadcrumb', () => {
  it('글 주인과 카테고리를 차례로 넣으면 링크 셋이 순서대로 읽히고, 사이의 화살표는 읽히지 않는다', () => {
    render(
      <Breadcrumb aria-label="글 주인과 카테고리">
        <BreadcrumbList>
          {CRUMBS.map(({ label, path }, index) => (
            <Fragment key={path}>
              {index > 0 && <BreadcrumbSeparator />}
              <BreadcrumbItem>
                <BreadcrumbLink render={<Link href={path} />}>{label}</BreadcrumbLink>
              </BreadcrumbItem>
            </Fragment>
          ))}
        </BreadcrumbList>
      </Breadcrumb>,
    );

    const categoryPath = screen.getByRole('navigation', { name: '글 주인과 카테고리' });
    const linkNames = within(categoryPath)
      .getAllByRole('link')
      .map((link) => link.textContent);
    expect(linkNames).toEqual(['운영 DB 길드', 'PostgreSQL', '성능']);

    const arrows = [...categoryPath.querySelectorAll('[data-slot="breadcrumb-separator"]')];
    expect(arrows.map((arrow) => isInaccessible(arrow))).toEqual([true, true]);
  });
});

describe('BreadcrumbList', () => {
  it('13px 글자 크기와 보조 글자색을 함께 가진다', () => {
    render(<BreadcrumbList />);

    expect(screen.getByRole('list')).toHaveClass('text-meta', 'text-muted-foreground');
  });
});
