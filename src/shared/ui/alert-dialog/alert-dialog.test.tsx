import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogTitle,
} from '@/shared/ui/alert-dialog';

function getAlertDialogOverlay() {
  const alertDialogOverlay = document.querySelector('[data-slot="alert-dialog-overlay"]');
  if (!alertDialogOverlay) throw new Error('확인창의 배경이 없습니다');

  return alertDialogOverlay;
}

describe('AlertDialog', () => {
  it('배경을 눌러도 닫히지 않고 Esc를 누르면 확인하지 않은 채 닫힌다', async () => {
    const user = userEvent.setup();
    const deletePost = jest.fn();
    render(
      <AlertDialog defaultOpen>
        <AlertDialogContent>
          <AlertDialogTitle>글을 삭제할까요?</AlertDialogTitle>
          <AlertDialogCancel>취소</AlertDialogCancel>
          <AlertDialogAction onClick={deletePost}>삭제</AlertDialogAction>
        </AlertDialogContent>
      </AlertDialog>,
    );
    const alertDialog = screen.queryByRole('alertdialog', { name: '글을 삭제할까요?' });
    expect(alertDialog).toBeInTheDocument();
    await waitFor(() => expect(alertDialog).toContainElement(document.activeElement as HTMLElement));

    await user.click(getAlertDialogOverlay());

    expect(alertDialog).toBeInTheDocument();

    await user.keyboard('{Escape}');

    await waitFor(() => expect(alertDialog).not.toBeInTheDocument());
    expect(deletePost).not.toHaveBeenCalled();
  });
});
