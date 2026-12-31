import { render, screen } from '@testing-library/react';

import { TokenScopeBadge } from '@/entities/agent-token/ui/token-scope-badge';
import type { AgentTokenResponseScopesItem } from '@/shared/api/generated';

describe('토큰의 권한 범위', () => {
  it.each<[AgentTokenResponseScopesItem, string, string]>([
    ['READ', '읽기', 'bg-hue-2'],
    ['DRAFT', '초안 쓰기', 'bg-hue-5'],
    ['REPLY', '메시지·답글', 'bg-hue-1'],
  ])('%s 권한은 "%s"라고 적힌 테두리 배지에 고유한 배경색을 쓴다', (scope, label, background) => {
    render(<TokenScopeBadge scope={scope} />);

    const badge = screen.getByText(label);
    expect(badge).toHaveAttribute('data-slot', 'badge');
    expect(badge).toHaveAttribute('data-variant', 'outline');
    expect(badge).toHaveClass(background);
  });

  it('검토 없이 바로 발행할 수 있는 권한은 위험 색 배지로 구분한다', () => {
    render(<TokenScopeBadge scope="PUBLISH" />);

    const badge = screen.getByText('바로 발행');
    expect(badge).toHaveAttribute('data-slot', 'badge');
    expect(badge).toHaveAttribute('data-variant', 'destructive');
  });
});
