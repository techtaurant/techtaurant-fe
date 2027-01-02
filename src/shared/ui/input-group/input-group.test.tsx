import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Search } from 'lucide-react';

import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from '@/shared/ui/input-group';

describe('InputGroup', () => {
  it('입력칸 옆의 아이콘을 누르면 입력칸에 포커스가 가고, 버튼을 누르면 버튼의 일만 한다', async () => {
    const user = userEvent.setup();
    const clearKeyword = jest.fn();
    render(
      <InputGroup>
        <InputGroupInput aria-label="검색어" />
        <InputGroupAddon>
          <Search data-testid="search-icon" />
        </InputGroupAddon>
        <InputGroupAddon align="inline-end">
          <InputGroupButton onClick={clearKeyword}>지우기</InputGroupButton>
        </InputGroupAddon>
      </InputGroup>,
    );

    await user.click(screen.getByTestId('search-icon'));

    expect(screen.getByRole('textbox', { name: '검색어' })).toHaveFocus();
    expect(clearKeyword).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: '지우기' }));

    expect(clearKeyword).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('textbox', { name: '검색어' })).not.toHaveFocus();
  });
});
