import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/shared/ui/collapsible';

describe('Collapsible', () => {
  it('답글 더 보기를 누르면 답글이 펼쳐지고, 다시 누르면 접힌다', async () => {
    const user = userEvent.setup();
    render(
      <Collapsible>
        <CollapsibleTrigger>답글 3개 더 보기</CollapsibleTrigger>
        <CollapsibleContent>저도 같은 문제를 겪었어요.</CollapsibleContent>
      </Collapsible>,
    );
    const moreRepliesButton = screen.getByRole('button', { name: '답글 3개 더 보기' });

    await user.click(moreRepliesButton);

    expect(screen.getByText('저도 같은 문제를 겪었어요.')).toBeVisible();
    expect(moreRepliesButton).toHaveAttribute('aria-expanded', 'true');

    await user.click(moreRepliesButton);

    expect(screen.queryByText('저도 같은 문제를 겪었어요.')).not.toBeInTheDocument();
    expect(moreRepliesButton).toHaveAttribute('aria-expanded', 'false');
  });
});
