import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { Combobox, ComboboxContent, ComboboxInput, ComboboxItem, ComboboxList } from '@/shared/ui/combobox';

const ROOM_NAMES = ['PostgreSQL', 'MySQL', 'Redis'];

function renderRoomCombobox() {
  render(
    <Combobox items={ROOM_NAMES}>
      <ComboboxInput aria-label="방" />
      <ComboboxContent>
        <ComboboxList>
          {(roomName: string) => (
            <ComboboxItem key={roomName} value={roomName}>
              {roomName}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>,
  );
}

const getRoomInput = () => screen.getByRole('combobox', { name: '방' });

describe('Combobox', () => {
  it('입력칸은 휴대폰에서 48px, 넓은 화면에서 40px 높이이고 너비를 꽉 채운다', () => {
    renderRoomCombobox();

    expect(getRoomInput().closest('[data-slot=input-group]')).toHaveClass('h-12', 'md:h-10', 'w-full');
  });

  it('후보 줄은 휴대폰에서 44px, 넓은 화면에서 32px보다 낮아지지 않는다', async () => {
    const user = userEvent.setup();
    renderRoomCombobox();

    await user.click(getRoomInput());

    expect(await screen.findByRole('option', { name: 'PostgreSQL' })).toHaveClass('min-h-11', 'md:min-h-8');
  });

  it('글자를 넣으면 맞는 후보만 남고, 방향키와 Enter로 고르면 입력칸에 들어가고 목록이 닫힌다', async () => {
    const user = userEvent.setup();
    renderRoomCombobox();

    await user.type(getRoomInput(), 'sql');
    await waitFor(() =>
      expect(screen.getAllByRole('option').map(({ textContent }) => textContent)).toEqual(['PostgreSQL', 'MySQL']),
    );

    await user.keyboard('{ArrowDown}{ArrowDown}{Enter}');

    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
    expect(getRoomInput()).toHaveValue('MySQL');
  });

  it('목록 열기 버튼을 누르면 후보가 보인다', async () => {
    const user = userEvent.setup();
    renderRoomCombobox();

    await user.click(screen.getByRole('button', { name: '목록 열기' }));

    expect(await screen.findByRole('option', { name: 'PostgreSQL' })).toBeVisible();
  });
});
