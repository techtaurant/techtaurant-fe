import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group';

describe('ToggleGroup', () => {
  beforeAll(() => {
    // Base UI는 Space를 누르면 PointerEvent로 클릭을 만드는데 jsdom에는 PointerEvent가 없다.
    Object.defineProperty(window, 'PointerEvent', { configurable: true, value: MouseEvent });
  });

  afterAll(() => {
    Reflect.deleteProperty(window, 'PointerEvent');
  });

  it('칩 줄에 Tab으로 들어가 오른쪽 방향키로 옮기고 Space로 다른 칩을 고른다', async () => {
    const user = userEvent.setup();
    render(
      <ToggleGroup defaultValue={['all']} variant="chip" size="chip" aria-label="대화 거르기">
        <ToggleGroupItem value="all">전체</ToggleGroupItem>
        <ToggleGroupItem value="message">메시지</ToggleGroupItem>
        <ToggleGroupItem value="post">글</ToggleGroupItem>
      </ToggleGroup>,
    );
    const allChip = screen.getByRole('button', { name: '전체' });
    const messageChip = screen.getByRole('button', { name: '메시지' });
    expect(allChip).toHaveAttribute('aria-pressed', 'true');

    await user.tab();
    expect(allChip).toHaveFocus();

    await user.keyboard('{ArrowRight}');
    expect(messageChip).toHaveFocus();

    await user.keyboard(' ');
    expect(messageChip).toHaveAttribute('aria-pressed', 'true');
    expect(allChip).toHaveAttribute('aria-pressed', 'false');
  });

  it('작은 칩은 칩 글자색과 작은 글자 크기를 함께 가진다', () => {
    render(
      <ToggleGroup variant="chip" size="sm" aria-label="대화 거르기">
        <ToggleGroupItem value="all">전체</ToggleGroupItem>
      </ToggleGroup>,
    );

    expect(screen.getByRole('button', { name: '전체' })).toHaveClass('text-secondary-foreground', 'text-control-sm');
  });
});
