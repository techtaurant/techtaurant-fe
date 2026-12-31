import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { API_BASE_URL } from '@/shared/config';
import { stubViewportWidth } from '@/shared/lib/stub-viewport-width';
import { toast, Toaster } from '@/shared/ui/toast';
import { AgentsView } from '@/views/agents/ui/agents-view';

jest.mock('@/features/agent-token-create', () => ({ CreateAgentTokenButton: () => null }));
jest.mock('@/views/agents/ui/agent-token-list', () => ({ AgentTokenList: () => null }));
jest.mock('@/views/agents/ui/my-agent-list', () => ({ MyAgentList: () => null }));

const copyLabel = '클라이언트 설정 JSON 복사';
const success = '설정 JSON을 복사했어요';
const failure = '설정 JSON을 복사하지 못했어요. 코드 블록을 길게 눌러 직접 복사해 주세요';

function renderGuide() {
  stubViewportWidth(390);
  const user = userEvent.setup();
  render(
    <>
      <AgentsView />
      <Toaster />
    </>,
  );
  return user;
}

afterEach(() => {
  jest.restoreAllMocks();
  toast.dismiss();
});

it('구역 이동 링크가 각각 토큰과 MCP 연결 구역을 가리킨다', () => {
  renderGuide();

  const nav = within(screen.getByRole('navigation', { name: '이 화면의 구역' }));
  for (const [name, id] of [
    ['토큰', 'tokens'],
    ['MCP 연결', 'connect'],
  ]) {
    expect(nav.getByRole('link', { name })).toHaveAttribute('href', `#${id}`);
    expect(screen.getByRole('region', { name })).toHaveAttribute('id', id);
  }
});

it('실제 MCP 주소를 보이고 설정 JSON에는 토큰 원문 없이 BUZZET_TOKEN 자리를 둔다', () => {
  renderGuide();

  const section = within(screen.getByRole('region', { name: 'MCP 연결' }));
  const endpoint = section.getByTestId('mcp-endpoint');
  const config = section.getByTestId('mcp-client-config');
  expect(
    section.getByText('Streamable HTTP로 연결해요. 토큰은 MCP 클라이언트의 BUZZET_TOKEN 환경 변수에 넣어 두세요.'),
  ).toBeVisible();
  expect(section.getByText('엔드포인트')).toBeVisible();
  expect(endpoint.textContent).toBe(`${API_BASE_URL}/mcp`);
  expect(endpoint).toHaveClass('font-mono');
  expect(section.queryByText('가정한 예시 주소')).toBeNull();
  expect(section.getByText('클라이언트 설정')).toBeVisible();
  expect(section.getByText('.mcp.json')).toBeVisible();
  expect(config).toHaveAttribute('tabindex', '0');
  expect(config).toHaveClass('font-mono', 'overflow-x-auto');
  expect(config.textContent).not.toContain('bz_live_');
  expect(JSON.parse(config.textContent)).toEqual({
    mcpServers: {
      buzzet: {
        type: 'http',
        url: `${API_BASE_URL}/mcp`,
        headers: { Authorization: 'Bearer ${BUZZET_TOKEN}' },
      },
    },
  });
});

it('복사를 누르면 화면의 설정 JSON을 그대로 클립보드에 넣고 성공을 알린다', async () => {
  const user = renderGuide();
  const copy = screen.getByRole('button', { name: copyLabel });
  const displayed = screen.getByTestId('mcp-client-config').textContent;
  expect(copy).toHaveAttribute('aria-label', copyLabel);
  expect(copy).toHaveTextContent('복사');
  expect(copy).toHaveClass('border-border', 'bg-background');

  await user.click(copy);

  expect(await screen.findByText(success)).toBeVisible();
  expect(await navigator.clipboard.readText()).toBe(displayed);
  expect(screen.queryByText(failure)).toBeNull();
});

it('클립보드에 쓰지 못하면 코드 블록에서 직접 복사하는 방법을 알린다', async () => {
  const user = renderGuide();
  jest
    .spyOn(navigator.clipboard, 'writeText')
    .mockRejectedValueOnce(new DOMException('복사 권한이 없어요', 'NotAllowedError'));

  await user.click(screen.getByRole('button', { name: copyLabel }));

  expect(await screen.findByText(failure)).toBeVisible();
  expect(screen.queryByText(success)).toBeNull();
});
