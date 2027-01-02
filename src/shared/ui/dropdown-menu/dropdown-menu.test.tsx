import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/shared/ui/dropdown-menu';

describe('DropdownMenu', () => {
  beforeAll(() => {
    // Base UI는 Enter를 누르면 PointerEvent로 클릭을 만드는데 jsdom에는 PointerEvent가 없다.
    Object.defineProperty(window, 'PointerEvent', { configurable: true, value: MouseEvent });
  });

  it('방향키로 두 번째 항목에 가서 Enter를 누르면 그 항목만 실행하고 메뉴가 닫힌다', async () => {
    const user = userEvent.setup();
    const editPost = jest.fn();
    const deletePost = jest.fn();
    render(
      <DropdownMenu>
        <DropdownMenuTrigger>더 보기</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem onClick={editPost}>수정</DropdownMenuItem>
          <DropdownMenuItem onClick={deletePost}>삭제</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>,
    );

    await user.tab();
    await user.keyboard('{Enter}');
    const menu = screen.queryByRole('menu');
    expect(menu).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('menuitem', { name: '수정' })).toHaveFocus());

    await user.keyboard('{ArrowDown}');
    await waitFor(() => expect(screen.getByRole('menuitem', { name: '삭제' })).toHaveFocus());

    await user.keyboard('{Enter}');

    await waitFor(() => expect(menu).not.toBeInTheDocument());
    expect(deletePost).toHaveBeenCalledTimes(1);
    expect(editPost).not.toHaveBeenCalled();
  });
});
