import { render, screen } from '@testing-library/react';

import { Empty } from '@/shared/ui/empty';

describe('Empty', () => {
  it('빈 상태는 안쪽 여백 24px을 가지고 바깥 여백은 부모에게 맡긴다', () => {
    render(<Empty>아직 글이 없어요</Empty>);

    const emptyState = screen.getByText('아직 글이 없어요');

    expect(emptyState).toHaveClass('p-6');
    expect(emptyState.className).not.toMatch(/(^|\s)-?m[xytrblse]?-/);
  });
});
