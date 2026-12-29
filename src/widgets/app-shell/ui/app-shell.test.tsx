import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { getQueryClient, ReactQueryProvider } from '@/shared/api/react-query-provider';
import { stubViewportWidth } from '@/shared/lib/stub-viewport-width';
import { TooltipProvider } from '@/shared/ui/tooltip';
import { AppShell } from '@/widgets/app-shell/ui/app-shell';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
  usePathname: () => '/search',
  useSearchParams: () => new URLSearchParams(),
}));

const respondToLoggedOutVisitor = async () => {
  const response = { ok: false, status: 401, json: async () => ({ status: 3008 }), clone: () => response };

  return response as unknown as Response;
};

// 폭이 바뀐 뒤 셸을 다시 그리게 하려면 rerender마다 새 요소를 넘겨야 한다.
const createAppShell = () => (
  <ReactQueryProvider>
    <TooltipProvider>
      <AppShell>본문</AppShell>
    </TooltipProvider>
  </ReactQueryProvider>
);

const getSidebarState = () => document.getElementById('primary-sidebar')?.dataset.state;

describe('앱 셸의 사이드바', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    global.fetch = jest.fn(respondToLoggedOutVisitor);
  });

  afterEach(() => {
    getQueryClient().clear();
    global.fetch = originalFetch;
  });

  it('1440px에서는 펼쳐져 있다', () => {
    stubViewportWidth(1440);

    render(createAppShell());

    expect(getSidebarState()).toBe('expanded');
  });

  it('1024px에서는 레일로 접혀 있고, "사이드바 펼치기"를 누르면 펼쳐진다', () => {
    stubViewportWidth(1024);
    render(createAppShell());
    expect(getSidebarState()).toBe('collapsed');

    fireEvent.click(screen.getByRole('button', { name: '사이드바 펼치기' }));

    expect(getSidebarState()).toBe('expanded');
  });

  it('1440px에서 접었다가 다시 펼친 뒤 1024px로 줄이면 접힌 레일이다', () => {
    stubViewportWidth(1440);
    const { rerender } = render(createAppShell());
    expect(getSidebarState()).toBe('expanded');
    fireEvent.click(screen.getByRole('button', { name: '사이드바 접기' }));
    expect(getSidebarState()).toBe('collapsed');
    fireEvent.click(screen.getByRole('button', { name: '사이드바 펼치기' }));
    expect(getSidebarState()).toBe('expanded');

    stubViewportWidth(1024);
    rerender(createAppShell());

    expect(getSidebarState()).toBe('collapsed');
  });

  it('키보드로 접고 펴도 포커스가 접고 펴는 버튼에 남는다', async () => {
    const user = userEvent.setup();
    stubViewportWidth(1440);
    render(createAppShell());
    act(() => screen.getByRole('button', { name: '사이드바 접기' }).focus());

    await user.keyboard('{Enter}');
    expect(screen.getByRole('button', { name: '사이드바 펼치기' })).toHaveFocus();

    await user.keyboard('{Enter}');
    expect(screen.getByRole('button', { name: '사이드바 접기' })).toHaveFocus();
  });
});
