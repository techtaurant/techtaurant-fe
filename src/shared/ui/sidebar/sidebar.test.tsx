import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';

import { stubViewportWidth } from '@/shared/lib/stub-viewport-width';
import { Sidebar, SidebarMenuButton, SidebarProvider } from '@/shared/ui/sidebar';

const CTRL_B = { key: 'b', code: 'KeyB', ctrlKey: true };

type Props = {
  open?: boolean;
  children?: ReactNode;
};

function ExampleApp({ open, children }: Props) {
  return (
    <SidebarProvider open={open}>
      <Sidebar id="primary-sidebar" variant="floating" collapsible="icon">
        <SidebarMenuButton aria-label="홈" tooltip="홈">
          <svg aria-hidden />
        </SidebarMenuButton>
      </Sidebar>
      {children}
    </SidebarProvider>
  );
}

const getSidebarState = () => document.getElementById('primary-sidebar')?.dataset.state;

// 메뉴 버튼은 이름을 aria-label로만 가지므로 화면의 "홈" 글자는 풍선뿐이다.
const isMenuNameBalloonVisible = () =>
  screen.queryAllByText('홈').some((balloon) => balloon.closest('[hidden]') === null);

describe('Sidebar', () => {
  beforeEach(() => {
    stubViewportWidth(1440);
  });

  it('Ctrl+B나 ⌘+B를 누를 때마다 접혔다가 다시 펼쳐진다', async () => {
    const user = userEvent.setup();
    render(<ExampleApp />);
    expect(getSidebarState()).toBe('expanded');

    await user.keyboard('{Control>}b{/Control}');
    expect(getSidebarState()).toBe('collapsed');
    await user.keyboard('{Control>}b{/Control}');
    expect(getSidebarState()).toBe('expanded');

    await user.keyboard('{Meta>}b{/Meta}');
    expect(getSidebarState()).toBe('collapsed');
    await user.keyboard('{Meta>}b{/Meta}');
    expect(getSidebarState()).toBe('expanded');
  });

  it('글을 쓰는 곳에서 Ctrl+B를 누르면 펼친 그대로이고 브라우저의 굵게도 막지 않는다', () => {
    render(
      <ExampleApp>
        <input aria-label="제목" />
        <textarea aria-label="메시지" />
        <div contentEditable role="textbox" aria-label="본문 편집기" />
      </ExampleApp>,
    );

    for (const name of ['제목', '메시지', '본문 편집기']) {
      const isDefaultAllowed = fireEvent.keyDown(screen.getByRole('textbox', { name }), CTRL_B);

      expect({ name, sidebarState: getSidebarState(), isDefaultAllowed }).toEqual({
        name,
        sidebarState: 'expanded',
        isDefaultAllowed: true,
      });
    }

    // 단축키를 아예 듣지 않아서 펼친 그대로인 것이 아님을 확인한다.
    fireEvent.keyDown(document.body, CTRL_B);
    expect(getSidebarState()).toBe('collapsed');
  });

  it('다른 곳이 이미 처리한 Ctrl+B와 한글을 조합하는 중의 Ctrl+B에는 펼친 그대로다', () => {
    render(
      <ExampleApp>
        <button type="button" onKeyDown={(event) => event.preventDefault()}>
          단축키를 직접 처리하는 버튼
        </button>
      </ExampleApp>,
    );

    fireEvent.keyDown(screen.getByRole('button', { name: '단축키를 직접 처리하는 버튼' }), CTRL_B);
    expect(getSidebarState()).toBe('expanded');

    const isDefaultAllowed = fireEvent.keyDown(document.body, { ...CTRL_B, isComposing: true });
    expect(getSidebarState()).toBe('expanded');
    expect(isDefaultAllowed).toBe(true);

    // 단축키를 아예 듣지 않아서 펼친 그대로인 것이 아님을 확인한다.
    fireEvent.keyDown(document.body, CTRL_B);
    expect(getSidebarState()).toBe('collapsed');
  });

  it('휴대폰 폭에서는 사이드바가 없고 Ctrl+B를 눌러도 아무것도 열리지 않는다', () => {
    const { unmount } = render(<ExampleApp />);
    expect(screen.queryByRole('button', { name: '홈' })).toBeInTheDocument();
    unmount();

    stubViewportWidth(767);
    render(<ExampleApp />);
    expect(screen.queryByRole('button', { name: '홈' })).not.toBeInTheDocument();

    const isDefaultAllowed = fireEvent.keyDown(document.body, CTRL_B);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '홈' })).not.toBeInTheDocument();
    expect(isDefaultAllowed).toBe(true);
  });

  it('메뉴에 포커스하면 접었을 때만 메뉴 이름이 풍선으로 보인다', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<ExampleApp open={false} />);

    await user.tab();
    expect(screen.getByRole('button', { name: '홈' })).toHaveFocus();
    expect(isMenuNameBalloonVisible()).toBe(true);
    unmount();

    render(<ExampleApp open />);

    await user.tab();
    expect(screen.getByRole('button', { name: '홈' })).toHaveFocus();
    expect(isMenuNameBalloonVisible()).toBe(false);
  });

  it('접었다가 펴도 펼침 상태를 쿠키에 남기지 않는다', () => {
    render(<ExampleApp />);

    fireEvent.keyDown(document.body, CTRL_B);
    expect(getSidebarState()).toBe('collapsed');
    fireEvent.keyDown(document.body, CTRL_B);
    expect(getSidebarState()).toBe('expanded');

    expect(document.cookie).not.toContain('sidebar_state');
  });
});
