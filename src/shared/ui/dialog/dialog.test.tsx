import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/shared/ui/dialog';

function renderProfileEditDialog() {
  render(
    <Dialog>
      <DialogTrigger>프로필 편집</DialogTrigger>
      <DialogContent>
        <DialogTitle>프로필 편집</DialogTitle>
      </DialogContent>
    </Dialog>,
  );

  return { triggerButton: screen.getByRole('button', { name: '프로필 편집' }) };
}

function getDialogOverlay() {
  const dialogOverlay = document.querySelector('[data-slot="dialog-overlay"]');
  if (!dialogOverlay) throw new Error('다이얼로그의 배경이 없습니다');

  return dialogOverlay;
}

describe('Dialog', () => {
  afterEach(() => {
    document.body.removeAttribute('style');
  });

  it('Esc를 누르면 닫히고 포커스가 다이얼로그를 연 버튼으로 돌아온다', async () => {
    const user = userEvent.setup();
    const { triggerButton } = renderProfileEditDialog();

    await user.click(triggerButton);
    const dialog = screen.queryByRole('dialog', { name: '프로필 편집' });
    expect(dialog).toBeInTheDocument();
    await waitFor(() => expect(dialog).toContainElement(document.activeElement as HTMLElement));

    await user.keyboard('{Escape}');

    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    await waitFor(() => expect(triggerButton).toHaveFocus());
  });

  it('배경을 누르면 닫힌다', async () => {
    const user = userEvent.setup();
    const { triggerButton } = renderProfileEditDialog();

    await user.click(triggerButton);
    const dialog = screen.queryByRole('dialog', { name: '프로필 편집' });
    expect(dialog).toBeInTheDocument();

    await user.click(getDialogOverlay());

    await waitFor(() => expect(dialog).not.toBeInTheDocument());
  });

  it('열려 있는 동안 뒤 화면의 스크롤을 막고 닫으면 원래대로 되돌린다', async () => {
    document.body.style.overflowY = 'scroll';
    const user = userEvent.setup();
    const { triggerButton } = renderProfileEditDialog();

    await user.click(triggerButton);
    await waitFor(() => expect(document.body.style.overflowY).toBe('hidden'));

    await user.keyboard('{Escape}');

    await waitFor(() => expect(document.body.style.overflowY).toBe('scroll'));
  });
});
