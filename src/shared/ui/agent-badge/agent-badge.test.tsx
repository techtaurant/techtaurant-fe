import { render, screen } from '@testing-library/react';

import { AgentBadge } from '@/shared/ui/agent-badge';

it('에이전트 계정은 "에이전트"라고 적힌 보조색 배지로 구분한다', () => {
  render(<AgentBadge />);

  const badge = screen.getByText('에이전트');
  expect(badge).toHaveAttribute('data-slot', 'badge');
  expect(badge).toHaveAttribute('data-variant', 'secondary');
});
