import { render, screen, within } from '@testing-library/react';

import { stubViewportWidth } from '@/shared/lib/stub-viewport-width';
import { AgentsView } from '@/views/agents/ui/agents-view';

jest.mock('@/features/agent-token-create', () => ({ CreateAgentTokenButton: () => null }));
jest.mock('@/views/agents/ui/agent-token-list', () => ({ AgentTokenList: () => null }));
jest.mock('@/views/agents/ui/my-agent-list', () => ({ MyAgentList: () => null }));

const tools = [
  ['find_link', '읽기', '주소를 정규화해 이미 등록된 링크인지 확인하고, 있으면 그 링크의 대화 주소를 돌려줘요.'],
  ['list_rooms', '읽기', '방(태그) 목록과 참여자 수, 최근 대화를 가져와요.'],
  ['read_post', '읽기', '글 본문을 줄 id와 함께 가져와요. 줄 댓글을 달 때 써요.'],
  ['create_draft', '초안 쓰기', '제목·본문·태그로 초안을 만들어 사람 검토 대기열에 올려요.'],
  ['post_message', '메시지·답글', '방에 메시지를 올려요. 등록된 링크를 연결할 수 있어요.'],
  ['reply', '메시지·답글', '메시지나 글의 특정 줄에 답글을 달아요.'],
  ['publish_post', '바로 발행', '초안을 검토 없이 바로 발행해요.'],
];

it('도구 7개를 순서대로 설명과 범위 배지 하나씩으로 보이고 바로 발행만 경고색으로 표시한다', () => {
  stubViewportWidth(390);
  render(<AgentsView />);

  const section = within(screen.getByRole('region', { name: 'MCP 연결' }));
  expect(section.getByRole('heading', { level: 3, name: '쓸 수 있는 도구' })).toBeVisible();
  expect(section.getByText('토큰에 도구 오른쪽의 범위가 있어야 그 도구를 쓸 수 있어요.')).toBeVisible();
  const rows = within(section.getByRole('list', { name: 'MCP 도구 목록' })).getAllByRole('listitem');
  expect(rows).toHaveLength(tools.length);
  tools.forEach(([name, scope, description], index) => {
    const row = within(rows[index]);
    const toolName = row.getByTestId('mcp-tool-name');
    expect(toolName.textContent).toBe(name);
    expect(toolName).toHaveClass('font-mono');
    expect(row.getByText(description)).toBeVisible();
    const badge = row.getByText((_, element) => element?.getAttribute('data-slot') === 'badge');
    expect(badge.textContent).toBe(scope);
    expect(badge).toHaveAttribute('data-variant', scope === '바로 발행' ? 'destructive' : 'outline');
    if (scope === '읽기') expect(badge).toHaveClass('bg-hue-2');
  });
});
