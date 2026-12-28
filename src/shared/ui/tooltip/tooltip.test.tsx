import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/shared/ui/tooltip';

describe('Tooltip', () => {
  it('아이콘 버튼에 Tab으로 포커스하면 설명 글자가 보인다', async () => {
    const user = userEvent.setup();
    render(
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger aria-label="알림" />
          <TooltipContent>새 알림 3개</TooltipContent>
        </Tooltip>
      </TooltipProvider>,
    );
    expect(screen.queryByText('새 알림 3개')).not.toBeInTheDocument();

    await user.tab();

    expect(screen.getByRole('button', { name: '알림' })).toHaveFocus();
    expect(screen.queryByText('새 알림 3개')).toBeInTheDocument();
  });
});
