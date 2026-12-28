import { render, screen, within } from '@testing-library/react';

import { BottomNavigation } from '@/widgets/app-shell/ui/bottom-navigation';

jest.mock('next/navigation', () => ({ usePathname: () => '/search' }));
jest.mock('@/entities/user', () => ({ useGetMe: () => ({ data: { id: 'my-id' } }) }));

describe('하단 메뉴', () => {
  it('검색 화면에서는 화면 낭독기가 "검색"만 현재 메뉴로 읽는다', () => {
    render(<BottomNavigation />);

    const menu = screen.getByRole('navigation', { name: '하단 메뉴' });
    const currentLinks = within(menu).getAllByRole('link', { current: 'page' });

    expect(currentLinks.map((link) => link.textContent)).toEqual(['검색']);
  });
});
