import { render, screen } from '@testing-library/react';

import { stubViewportWidth } from '@/shared/lib/stub-viewport-width';
import { SidebarDrawer } from '@/shared/ui/sidebar-drawer';

const showModal = jest.fn();

const openDrawer = () => {
  const onClose = jest.fn();
  render(
    <SidebarDrawer isOpen onClose={onClose}>
      {() => <p>카테고리 목록</p>}
    </SidebarDrawer>,
  );

  return { onClose };
};

describe('카테고리 서랍', () => {
  beforeAll(() => {
    // jsdom에는 dialog를 여닫는 기능이 없어 빈 함수로 두고, 열렸는지는 showModal을 불렀는지로 본다.
    Object.assign(HTMLDialogElement.prototype, { showModal, close: jest.fn() });
  });

  beforeEach(() => {
    showModal.mockClear();
  });

  it('1000px에서 열면 목록이 보이고 닫히지 않는다', () => {
    stubViewportWidth(1000);

    const { onClose } = openDrawer();

    expect(onClose).not.toHaveBeenCalled();
    expect(showModal).toHaveBeenCalledTimes(1);
    expect(screen.getByText('카테고리 목록')).toBeInTheDocument();
  });

  it('1024px에서 열면 목록이 본문 옆에 있으므로 바로 닫힌다', () => {
    stubViewportWidth(1024);

    const { onClose } = openDrawer();

    expect(onClose).toHaveBeenCalled();
    expect(showModal).not.toHaveBeenCalled();
  });
});
