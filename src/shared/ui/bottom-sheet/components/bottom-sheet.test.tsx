import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { BottomSheet } from '@/shared/ui/bottom-sheet/components/bottom-sheet';

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function close() {
    this.removeAttribute('open');
  };
});

const renderOpenBottomSheet = (onClose: () => void) => {
  render(
    <BottomSheet isOpen onClose={onClose}>
      <p>시트 내용</p>
    </BottomSheet>,
  );

  return screen.getByRole('dialog', { hidden: true });
};

describe('BottomSheet', () => {
  it('Esc로 취소 이벤트가 오면 닫힘 애니메이션 뒤에 onClose를 한 번 부른다', async () => {
    const onClose = jest.fn();
    const dialog = renderOpenBottomSheet(onClose);

    fireEvent(dialog, new Event('cancel', { cancelable: true }));

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  });

  it('배경(dialog 자신)을 누르면 닫힘 애니메이션 뒤에 onClose를 부른다', async () => {
    const onClose = jest.fn();
    const dialog = renderOpenBottomSheet(onClose);

    fireEvent.click(dialog);

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  });

  it('패널 안쪽을 누르면 onClose를 부르지 않는다', () => {
    const onClose = jest.fn();
    renderOpenBottomSheet(onClose);

    fireEvent.click(screen.getByText('시트 내용'));

    expect(onClose).not.toHaveBeenCalled();
  });

  it('사라지면 열기 전에 포커스가 있던 요소로 포커스를 되돌린다', () => {
    const trigger = document.createElement('button');
    document.body.appendChild(trigger);
    trigger.focus();
    const { unmount } = render(
      <BottomSheet isOpen onClose={jest.fn()}>
        <button type="button">시트 안 버튼</button>
      </BottomSheet>,
    );
    screen.getByText('시트 안 버튼').focus();

    unmount();

    expect(trigger).toHaveFocus();
    trigger.remove();
  });
});
