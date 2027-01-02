import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';

import { createCategory } from '@/entities/category/testing/create-category';
import { CategoryTreeSheet } from '@/entities/category/ui/category-tree-sheet';

jest.mock('next/navigation', () => ({
  usePathname: () => '/orgs/org-1',
  useSearchParams: () => new URLSearchParams('tab=posts'),
}));

// 주소가 바뀌는 것은 E2E가 확인한다. 여기서는 라우터 없이 줄을 눌렀을 때의 시트만 본다.
jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ scroll: _scroll, onClick, ...anchorProps }: ComponentProps<'a'> & { scroll?: boolean }) => (
    <a
      {...anchorProps}
      onClick={(event) => {
        event.preventDefault();
        onClick?.(event);
      }}
    />
  ),
}));

// 스크롤 상자가 부르지만 jsdom에는 없는 기능이다.
Element.prototype.getAnimations ??= () => [];

const CATEGORIES = [
  createCategory({ id: 'java', name: 'java', path: 'java', postCount: 2 }),
  createCategory({ id: 'spring', name: 'spring', path: 'java/spring', parentId: 'java', postCount: 2 }),
  createCategory({ id: 'kotlin', name: 'kotlin', path: 'kotlin', postCount: 1 }),
  createCategory({ id: 'ktor', name: 'ktor', path: 'kotlin/ktor', parentId: 'kotlin', postCount: 0 }),
];

const renderSheet = (selectedCategoryPath = '') => {
  render(<CategoryTreeSheet categories={CATEGORIES} totalPostCount={3} selectedCategoryPath={selectedCategoryPath} />);
};

const getSheetButton = () => screen.getByRole('button', { name: '카테고리 보기', hidden: true });

const openSheetAndSelect = async (linkName: string) => {
  const user = userEvent.setup();
  await user.click(getSheetButton());
  const sheet = await screen.findByRole('dialog', { name: '카테고리' });
  await user.click(within(sheet).getByRole('link', { name: linkName }));
};

describe('카테고리 시트', () => {
  it('아래 단계가 있는 줄을 고르면 이어서 고를 수 있게 열어 둔다', async () => {
    renderSheet();
    await openSheetAndSelect('java, 글 2개');

    expect(getSheetButton()).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('dialog', { name: '카테고리' })).toBeInTheDocument();
  });

  it.each([
    { row: '마지막 단계의 줄', selectedCategoryPath: 'java', linkName: 'spring, 글 2개' },
    { row: '아래 단계에 글이 없는 줄', selectedCategoryPath: '', linkName: 'kotlin, 글 1개' },
    { row: '전체', selectedCategoryPath: 'java', linkName: '전체, 글 3개' },
  ])('$row: 고르면 닫고 버튼으로 돌아간다', async ({ selectedCategoryPath, linkName }) => {
    renderSheet(selectedCategoryPath);
    await openSheetAndSelect(linkName);

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(getSheetButton()).toHaveFocus();
  });

  it('닫힌 동안에도 고른 경로를 버튼 옆에 보이고 버튼의 설명으로 읽어 준다', () => {
    renderSheet('java/spring');

    expect(screen.getByText('java / spring')).toBeInTheDocument();
    expect(getSheetButton()).toHaveAccessibleDescription('고른 카테고리: java / spring');
  });
});
