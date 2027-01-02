import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { Checkbox } from '@/shared/ui/checkbox';

describe('Checkbox', () => {
  beforeAll(() => {
    // Base UI는 Space를 누르면 PointerEvent로 클릭을 만드는데 jsdom에는 PointerEvent가 없다.
    Object.defineProperty(window, 'PointerEvent', { configurable: true, value: MouseEvent });
  });

  it('Tab으로 가서 Space를 누르면 켜지고, 이름표를 누르면 다시 꺼진다', async () => {
    const user = userEvent.setup();
    render(
      <label>
        <Checkbox />
        <span>글 읽기</span>
      </label>,
    );
    const readPostsCheckbox = screen.getByRole('checkbox', { name: '글 읽기' });

    await user.tab();
    await user.keyboard(' ');
    expect(readPostsCheckbox).toHaveAttribute('aria-checked', 'true');

    await user.click(screen.getByText('글 읽기'));
    expect(readPostsCheckbox).toHaveAttribute('aria-checked', 'false');
  });
});
