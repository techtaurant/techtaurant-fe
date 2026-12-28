import { fireEvent, render, screen } from '@testing-library/react';
import { usePathname } from 'next/navigation';

import { Header } from '@/widgets/app-shell/ui/header';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
  usePathname: jest.fn(),
  useSearchParams: () => new URLSearchParams(),
}));
jest.mock('@/widgets/app-shell/ui/auth-section', () => ({ AuthSection: () => null }));

describe('헤더 검색칸', () => {
  it('검색 화면에서 쓰던 글자는 글 목록으로 옮기면 비워진다', () => {
    jest.mocked(usePathname).mockReturnValue('/search');
    const { rerender } = render(<Header />);
    fireEvent.change(screen.getByPlaceholderText('검색'), { target: { value: '쓰다 만 검색어' } });
    expect(screen.getByPlaceholderText('검색')).toHaveValue('쓰다 만 검색어');

    jest.mocked(usePathname).mockReturnValue('/posts');
    rerender(<Header />);

    expect(screen.getByPlaceholderText('검색')).toHaveValue('');
  });
});
