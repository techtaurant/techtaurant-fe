import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select';

const EXPIRY_OPTIONS = [
  { value: 30, label: '30일' },
  { value: 90, label: '90일' },
  { value: 365, label: '1년' },
];

describe('Select', () => {
  beforeAll(() => {
    // Base UI는 Enter를 누르면 PointerEvent로 클릭을 만드는데 jsdom에는 PointerEvent가 없다.
    Object.defineProperty(window, 'PointerEvent', { configurable: true, value: MouseEvent });
  });

  it('키보드만으로 열어 두 번째 항목을 고르면 그 글자가 상자에 보이고 목록이 닫힌다', async () => {
    const user = userEvent.setup();
    render(
      <Select items={EXPIRY_OPTIONS} defaultValue={30}>
        <SelectTrigger aria-label="만료 기간">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {EXPIRY_OPTIONS.map(({ value, label }) => (
            <SelectItem key={value} value={value}>
              {label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>,
    );
    const expirySelect = screen.getByRole('combobox', { name: '만료 기간' });
    expect(expirySelect).toHaveTextContent('30일');

    await user.tab();
    await user.keyboard('{Enter}');
    await waitFor(() => expect(screen.getByRole('option', { name: '30일' })).toHaveFocus());

    await user.keyboard('{ArrowDown}');
    await waitFor(() => expect(screen.getByRole('option', { name: '90일' })).toHaveFocus());

    await user.keyboard('{Enter}');
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
    expect(expirySelect).toHaveTextContent('90일');
  });
});
