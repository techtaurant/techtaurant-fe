import { render, screen } from '@testing-library/react';

import { Button } from '@/shared/ui/button';

describe('Button', () => {
  it('작은 주 버튼은 주 버튼 글자색과 작은 글자 크기를 함께 가진다', () => {
    render(<Button size="sm">저장</Button>);

    expect(screen.getByRole('button', { name: '저장' })).toHaveClass('text-primary-foreground', 'text-control-sm');
  });

  it('터치 아이콘 버튼은 44px이고 넓은 화면에서는 40px이다', () => {
    render(<Button size="icon-touch" aria-label="닫기" />);

    expect(screen.getByRole('button', { name: '닫기' })).toHaveClass('size-11', 'md:size-10');
  });
});
