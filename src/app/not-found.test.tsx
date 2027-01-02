import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';

import NotFound from '@/app/not-found';

jest.mock('@/widgets/app-shell', () => ({ AppShell: ({ children }: { children: ReactNode }) => children }));

describe('없는 주소 화면', () => {
  it('페이지를 찾을 수 없다고 알리고 홈으로 가는 링크를 보인다', () => {
    render(<NotFound />);

    expect(screen.getByRole('heading', { name: '페이지를 찾을 수 없어요' })).toBeVisible();
    expect(screen.getByRole('link', { name: '홈으로 가기' })).toHaveAttribute('href', '/');
  });
});
