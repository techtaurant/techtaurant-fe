import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/shared/ui/sheet';

describe('Sheet', () => {
  it('열면 닫기 버튼이 있고 누르면 닫힌다', async () => {
    const user = userEvent.setup();
    render(
      <Sheet>
        <SheetTrigger>카테고리 열기</SheetTrigger>
        <SheetContent>
          <SheetTitle>카테고리</SheetTitle>
        </SheetContent>
      </Sheet>,
    );

    await user.click(screen.getByRole('button', { name: '카테고리 열기' }));
    const sheet = screen.queryByRole('dialog', { name: '카테고리' });
    expect(sheet).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '닫기' }));

    await waitFor(() => expect(sheet).not.toBeInTheDocument());
  });
});
