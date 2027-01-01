import { render, screen, within } from '@testing-library/react';

import { createCategory } from '@/entities/category/testing/create-category';
import type { CategoryResponse } from '@/shared/api/generated';
import { OwnerPostsLayout, OwnerPostsSkeleton } from '@/widgets/owner-page/ui/owner-posts-layout';

jest.mock('next/navigation', () => ({
  usePathname: () => '/orgs/org-1',
  useSearchParams: () => new URLSearchParams(),
}));

// 스크롤 상자가 부르지만 jsdom에는 없는 기능이다.
Element.prototype.getAnimations ??= () => [];

const JAVA = createCategory({ id: 'java', name: 'java', path: 'java', postCount: 3 });

const createLayout = (categories: CategoryResponse[], selectedCategoryPath = '') => (
  <OwnerPostsLayout categories={categories} totalPostCount={5} selectedCategoryPath={selectedCategoryPath}>
    <button type="button">첫 글</button>
  </OwnerPostsLayout>
);

describe('카테고리와 글의 틀', () => {
  it('고른 카테고리가 옆 목록에서 고른 줄이고, "카테고리 보기" 버튼 옆에도 있다', () => {
    render(createLayout([JAVA], 'java'));

    const categoryRail = within(screen.getByTestId('category-rail'));
    expect(categoryRail.getByRole('link', { name: '전체, 글 5개' })).not.toHaveAttribute('aria-current');
    expect(categoryRail.getByRole('link', { name: 'java, 글 3개' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('button', { name: '카테고리 보기' })).toHaveAccessibleDescription('고른 카테고리: java');
  });

  it('이름이 같은 부모 중 원본 경로가 맞는 한 줄만 고르고 그 자식의 주소를 보존한다', () => {
    const categories = [
      JAVA,
      createCategory({ id: 'space', name: 'java ', path: 'java ', postCount: 2 }),
      createCategory({ parentId: 'space', name: 'spring', path: 'java /spring', postCount: 2 }),
    ];
    const { rerender } = render(createLayout(categories, 'java '));
    const rail = within(screen.getByTestId('category-rail'));
    const selected = rail.getByRole('link', { current: 'page' });
    expect(selected).toHaveAccessibleName('java, 글 2개');
    expect(selected).toHaveAttribute('href', '/orgs/org-1?category=java+');
    expect(rail.getByRole('link', { name: 'spring, 글 2개' })).toHaveAttribute(
      'href',
      '/orgs/org-1?category=java+%2Fspring',
    );

    rerender(createLayout(categories, ' java'));
    expect(rail.queryByRole('link', { current: 'page' })).not.toBeInTheDocument();
    expect(rail.queryByRole('link', { name: 'spring, 글 2개' })).not.toBeInTheDocument();
  });

  it.each([
    { situation: '카테고리가 하나도 없으면', categories: [] },
    { situation: '글이 있는 카테고리가 없으면', categories: [createCategory({ postCount: 0 })] },
  ])('$situation 옆 목록과 버튼 없이 글만 있다', ({ categories }) => {
    render(createLayout(categories));

    expect(screen.getByRole('button')).toHaveTextContent('첫 글');
    expect(screen.queryByTestId('category-rail')).not.toBeInTheDocument();
  });

  it('카테고리가 글보다 늦게 와도 보던 글의 포커스를 잃지 않는다', () => {
    const { rerender } = render(createLayout([]));
    screen.getByRole('button', { name: '첫 글' }).focus();

    rerender(createLayout([JAVA]));

    expect(screen.getByTestId('category-rail')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '첫 글' })).toHaveFocus();
  });

  it('뼈대는 상태 영역 하나 안에 옆 목록, 버튼, 글 세 줄의 자리를 둔다', () => {
    render(<OwnerPostsSkeleton />);

    const skeleton = within(screen.getByRole('status', { name: '글을 불러오는 중' }));
    expect(skeleton.getByTestId('category-rail')).toBeInTheDocument();
    expect(skeleton.getByTestId('category-button')).toBeInTheDocument();
    expect(skeleton.getAllByTestId('post-row-skeleton')).toHaveLength(3);
  });
});
