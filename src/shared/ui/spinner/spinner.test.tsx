import { render, screen } from '@testing-library/react';

import { Spinner } from '@/shared/ui/spinner';

describe('Spinner', () => {
  it('화면 낭독기는 불러오는 중이라고 읽는다', () => {
    render(<Spinner />);

    expect(screen.getByRole('status')).toHaveAccessibleName('불러오는 중');
  });
});
